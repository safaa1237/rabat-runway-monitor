import { AIRPORT, RADIUS_NM } from './airport';
export type Flight = { id: string; callsign: string; registration: string | null; latitude: number; longitude: number; altitude: number | null; verticalSpeed: number | null; heading: number; speed: number | null; distanceNm: number; observedAt: string | null };
export type FlightSnapshot = { flights: Flight[]; fetchedAt: string; provider: 'adsb.fi' };
export function distanceNm(lat: number, lon: number) {
  const rad = Math.PI / 180;
  const a = Math.sin((lat - AIRPORT.latitude) * rad / 2) ** 2 + Math.cos(lat * rad) * Math.cos(AIRPORT.latitude * rad) * Math.sin((lon - AIRPORT.longitude) * rad / 2) ** 2;
  return 3440.065 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
export function flightStatus(vspeed: number | null) { return vspeed === null ? 'Unknown' : vspeed < 0 ? 'Descending' : vspeed > 0 ? 'Climbing' : 'Level'; }
export function flightBounds() {
  const latitudeDelta = RADIUS_NM / 60;
  const longitudeDelta = latitudeDelta / Math.cos((AIRPORT.latitude + latitudeDelta) * Math.PI / 180);
  return [AIRPORT.latitude + latitudeDelta, AIRPORT.latitude - latitudeDelta, AIRPORT.longitude - longitudeDelta, AIRPORT.longitude + longitudeDelta].join(',');
}
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : null;
export function normalizeFlights(rows: unknown[], now = Date.now()): Flight[] {
  return rows.flatMap((row) => {
    if (!row || typeof row !== 'object' || Array.isArray(row)) return [];
    const r = row as Record<string, unknown>;
    const latitude = number(r.lat), longitude = number(r.lon);
    if (latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || typeof r.hex !== 'string') return [];
    const distance = distanceNm(latitude, longitude);
    if (distance > RADIUS_NM) return [];
    const seen = number(r.seen_pos);
    return [{ id: r.hex, callsign: typeof r.flight === 'string' && r.flight.trim() ? r.flight.trim() : r.hex,
      registration: typeof r.r === 'string' ? r.r : null, latitude, longitude,
      altitude: r.alt_baro === 'ground' ? 0 : number(r.alt_baro),
      verticalSpeed: number(r.baro_rate) ?? number(r.geom_rate),
      speed: number(r.gs), heading: number(r.track) ?? 0, distanceNm: distance,
      observedAt: seen === null || seen < 0 ? null : new Date(now - seen * 1000).toISOString() }];
  });
}

export function flightColorClass(flight: Pick<Flight, 'altitude' | 'verticalSpeed'>) {
  if (flight.verticalSpeed !== null && flight.verticalSpeed > 0) return 'climbing';
  if (flight.verticalSpeed !== null && flight.verticalSpeed < 0 && flight.altitude !== null && flight.altitude < 6000) return 'descending';
  return '';
}
