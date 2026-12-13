import { AIRPORT, RADIUS_NM } from './airport';
export type Flight = { id: string; callsign: string; registration: string | null; latitude: number; longitude: number; altitude: number | null; verticalSpeed: number | null; heading: number; speed: number | null; distanceNm: number; observedAt: string | null };
export type FlightSnapshot = { flights: Flight[]; fetchedAt: string; access: 'anonymous' | 'authenticated' };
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
export function normalizeFlights(rows: unknown[]): Flight[] {
  return rows.flatMap((row) => {
    if (!Array.isArray(row)) return [];
    const latitude = number(row[6]), longitude = number(row[5]);
    if (latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || typeof row[0] !== 'string') return [];
    const distance = distanceNm(latitude, longitude);
    if (distance > RADIUS_NM) return [];
    const altitude = number(row[7]);
    const verticalSpeed = number(row[11]);
    const speed = number(row[9]);
    const positionTime = number(row[3]);
    return [{ id: row[0], callsign: typeof row[1] === 'string' && row[1].trim() ? row[1].trim() : row[0], registration: null, latitude, longitude,
      altitude: altitude === null ? null : Math.round(altitude / 0.3048),
      verticalSpeed: verticalSpeed === null ? null : Math.round(verticalSpeed * 60 / 0.3048),
      speed: speed === null ? null : Math.round(speed / 0.514444),
      heading: number(row[10]) ?? 0, distanceNm: distance,
      observedAt: positionTime === null ? null : new Date(positionTime * 1000).toISOString() }];
  });
}
