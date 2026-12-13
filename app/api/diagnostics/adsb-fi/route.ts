import { AIRPORT, RADIUS_NM } from '@/lib/airport';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 25;

// Fixed diagnostic target; never accepts arbitrary URLs or credentials.
export async function GET() {
  const started = Date.now();
  const headers = { 'Cache-Control': 'no-store' };
  const context = { provider: 'adsb.fi', attribution: 'https://adsb.fi', radiusNm: RADIUS_NM, airport: AIRPORT.icao };
  try {
    const response = await fetch(`https://opendata.adsb.fi/api/v3/lat/${AIRPORT.latitude}/lon/${AIRPORT.longitude}/dist/${RADIUS_NM}`, {
      headers: { Accept: 'application/json' },
      next: { revalidate: 30 },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return Response.json({ ...context, ok: false, code: 'UPSTREAM_HTTP_ERROR', upstreamStatus: response.status, elapsedMs: Date.now() - started }, { status: 502, headers });
    const body: unknown = await response.json();
    const aircraft = body && typeof body === 'object' && 'ac' in body ? body.ac : undefined;
    if (!Array.isArray(aircraft)) return Response.json({ ...context, ok: false, code: 'UNEXPECTED_RESPONSE', upstreamStatus: response.status, elapsedMs: Date.now() - started }, { status: 502, headers });
    return Response.json({ ...context, ok: true, upstreamStatus: response.status, aircraftCount: aircraft.length, message: aircraft.length ? 'Connection works; aircraft were reported in the requested area.' : 'Connection works; no aircraft were reported in the requested area.', elapsedMs: Date.now() - started }, { headers });
  } catch (error) {
    const timeout = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
    return Response.json({ ...context, ok: false, code: timeout ? 'UPSTREAM_TIMEOUT' : 'UPSTREAM_NETWORK_OR_JSON_ERROR', elapsedMs: Date.now() - started }, { status: timeout ? 504 : 502, headers });
  }
}
