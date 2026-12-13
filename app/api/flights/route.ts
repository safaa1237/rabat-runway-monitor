import { AIRPORT, RADIUS_NM } from '@/lib/airport';
import { normalizeFlights, type FlightSnapshot } from '@/lib/flights';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;
type Feed = { snapshot?: FlightSnapshot; pending?: Promise<void>; retryAt: number; error?: string; status?: number };
const state = globalThis as typeof globalThis & { adsbFiFeed?: Feed };
const feed = state.adsbFiFeed ??= { retryAt: 0 };
async function refresh() {
  try {
    const response = await fetch(`https://opendata.adsb.fi/api/v3/lat/${AIRPORT.latitude}/lon/${AIRPORT.longitude}/dist/${RADIUS_NM}`, { headers: { Accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!response.ok) {
      feed.status = response.status === 429 ? 429 : 502;
      const retry = Number(response.headers.get('Retry-After'));
      if (Number.isFinite(retry) && retry > 0) feed.retryAt = Date.now() + Math.max(20, retry) * 1000;
      throw new Error(response.status === 429 ? 'adsb.fi rate limit reached. Retrying shortly.' : `adsb.fi returned HTTP ${response.status}. Retrying shortly.`);
    }
    const body = await response.json();
    if (!body || !Array.isArray(body.ac)) throw new Error('Unexpected adsb.fi response.');
    feed.snapshot = { flights: normalizeFlights(body.ac, typeof body.now === 'number' && Number.isFinite(body.now) ? body.now : Date.now()), fetchedAt: new Date().toISOString(), provider: 'adsb.fi' };
    feed.error = undefined;
    feed.status = undefined;
  } catch (error) {
    feed.error = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError') ? 'adsb.fi request timed out. Retrying shortly.' : error instanceof Error && !['TypeError', 'SyntaxError'].includes(error.name) ? error.message : 'Unable to reach adsb.fi. Retrying shortly.';
    feed.status ??= 502;
  } finally { feed.retryAt = Math.max(feed.retryAt, Date.now() + 20000); }
}
export async function GET() {
  if (Date.now() >= feed.retryAt && !feed.pending) feed.pending = refresh().finally(() => { feed.pending = undefined; });
  if (feed.pending) await feed.pending;
  const headers = { 'Cache-Control': 'no-store' };
  if (feed.error) return Response.json({ error: feed.error, code: 'ADSB_FI_ERROR' }, { status: feed.status ?? 502, headers: { ...headers, 'Retry-After': String(Math.max(1, Math.ceil((feed.retryAt - Date.now()) / 1000))) } });
  return Response.json(feed.snapshot, { headers });
}
