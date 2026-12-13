import {
  flightBounds,
  normalizeFlights,
  type FlightSnapshot,
} from "@/lib/flights";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 45;
type Feed = {
  snapshot?: FlightSnapshot;
  pending?: Promise<FlightSnapshot>;
  retryAt: number;
  error?: string;
  status?: number;
  code?: string;
  token?: string;
  tokenExpiresAt?: number;
};
// In-memory cache for this local Node process, shared across browser tabs.
const state = globalThis as typeof globalThis & { openSkyFeed?: Feed };
const feed = (state.openSkyFeed ??= { retryAt: 0 });
class FeedError extends Error {
  constructor(
    message: string,
    public status = 502,
    public retrySeconds = 30,
    public code = "UPSTREAM_ERROR",
  ) {
    super(message);
  }
}
async function openSkyFetch(stage: 'authentication' | 'positions', url: string | URL, options: RequestInit) {
  try {
    return await fetch(url, { ...options, signal: AbortSignal.timeout(15000) });
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    const timeout = name === 'TimeoutError' || name === 'AbortError';
    const cause = error && typeof error === 'object' && 'cause' in error ? error.cause : undefined;
    const networkCode = cause && typeof cause === 'object' && 'code' in cause && typeof cause.code === 'string' ? cause.code : undefined;
    // Do not log request headers, tokens, credentials, or upstream bodies.
    console.warn('OpenSky request failed', { stage, timeout, networkCode });
    throw new FeedError(
      timeout ? `OpenSky ${stage} request timed out. If this works locally but fails on Vercel, the hosting network may be blocked by OpenSky.` : `Could not connect to OpenSky ${stage} service. Check the hosting network and OpenSky availability.`,
      timeout ? 504 : 502, 60,
      timeout ? 'OPENSKY_TIMEOUT' : 'OPENSKY_NETWORK_ERROR',
    );
  }
}
async function accessToken(): Promise<string | null> {
  const clientId = process.env.OPENSKY_CLIENT_ID?.trim();
  const clientSecret = process.env.OPENSKY_CLIENT_SECRET?.trim();
  if (!clientId && !clientSecret) return null;
  if (!clientId || !clientSecret)
    throw new FeedError(
      "Set both OPENSKY_CLIENT_ID and OPENSKY_CLIENT_SECRET in Vercel Environment Variables (or .env.local for local development), then redeploy.",
      503,
    );
  if (feed.token && (feed.tokenExpiresAt ?? 0) > Date.now()) return feed.token;
  const response = await openSkyFetch(
    "authentication",
    "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: clientId,
        client_secret: clientSecret,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    },
  );
  if (!response.ok)
    throw new FeedError(
      response.status === 400 || response.status === 401
        ? "OpenSky rejected the API client credentials. Check OPENSKY_CLIENT_ID and OPENSKY_CLIENT_SECRET in Vercel and redeploy."
        : `OpenSky authentication service returned HTTP ${response.status}.`,
      502, 60, "OPENSKY_AUTH_ERROR",
    );
  const body = await response.json();
  if (
    typeof body.access_token !== "string" ||
    typeof body.expires_in !== "number"
  )
    throw new FeedError("Unexpected OpenSky authentication response.");
  feed.token = body.access_token;
  feed.tokenExpiresAt = Date.now() + Math.max(0, body.expires_in - 60) * 1000;
  return body.access_token;
}
async function fetchSnapshot(): Promise<FlightSnapshot> {
  const token = await accessToken();
  const [north, south, west, east] = flightBounds().split(",");
  const url = new URL("https://opensky-network.org/api/states/all");
  for (const [key, value] of Object.entries({
    lamin: south,
    lamax: north,
    lomin: west,
    lomax: east,
  }))
    url.searchParams.set(key, value);
  const headers: Record<string, string> = { Accept: "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await openSkyFetch("positions", url, {
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 401) {
    feed.token = undefined;
    feed.tokenExpiresAt = 0;
    throw new FeedError(
      "OpenSky rejected authentication. Retrying with a fresh token.",
    );
  }
  if (response.status === 429) {
    const seconds = Number(
      response.headers.get("X-Rate-Limit-Retry-After-Seconds") ??
        response.headers.get("Retry-After") ??
        60,
    );
    throw new FeedError(
      "OpenSky daily quota or rate limit reached. Updates are paused until retry is allowed.",
      429,
      Number.isFinite(seconds) ? Math.max(30, seconds) : 60,
    );
  }
  if (!response.ok)
    throw new FeedError(
      response.status === 403
        ? "OpenSky denied access (HTTP 403). The account or hosting network may be restricted."
        : `OpenSky flight positions returned HTTP ${response.status}.`,
      502, 60, response.status === 403 ? 'OPENSKY_ACCESS_DENIED' : 'OPENSKY_HTTP_ERROR',
    );
  const body: unknown = await response.json();
  if (
    !body ||
    typeof body !== "object" ||
    !("states" in body) ||
    (body.states !== null && !Array.isArray(body.states))
  )
    throw new FeedError("Unexpected OpenSky response.");
  return {
    flights: normalizeFlights(body.states ?? []),
    fetchedAt: new Date().toISOString(),
    access: token ? "authenticated" : "anonymous",
  };
}
export async function GET() {
  const headers = { "Cache-Control": "no-store" };
  if (Date.now() >= feed.retryAt && !feed.pending) {
    feed.pending = fetchSnapshot()
      .then((snapshot) => {
        feed.snapshot = snapshot;
        feed.error = undefined;
        feed.status = undefined;
        feed.code = undefined;
        feed.retryAt = Date.now() + 30000;
        return snapshot;
      })
      .catch((error) => {
        feed.error =
          error instanceof FeedError
            ? error.message
            : "Unable to reach OpenSky Network. Retrying shortly.";
        feed.status = error instanceof FeedError ? error.status : 502;
        feed.code = error instanceof FeedError ? error.code : "UPSTREAM_ERROR";
        feed.retryAt =
          Date.now() +
          (error instanceof FeedError ? error.retrySeconds : 30) * 1000;
        throw error;
      })
      .finally(() => {
        feed.pending = undefined;
      });
  }
  if (feed.pending) {
    try {
      await feed.pending;
    } catch {
      /* Sanitized below. */
    }
  }
  if (feed.error)
    return Response.json(
      { error: feed.error, code: feed.code ?? "UPSTREAM_ERROR" },
      {
        status: feed.status ?? 502,
        headers: {
          ...headers,
          "Retry-After": String(
            Math.max(1, Math.ceil((feed.retryAt - Date.now()) / 1000)),
          ),
        },
      },
    );
  return Response.json(feed.snapshot, { headers });
}
