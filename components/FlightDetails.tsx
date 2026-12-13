import { flightStatus, type Flight } from '@/lib/flights';

export default function FlightDetails({ flight, stale }: { flight: Flight; stale: boolean }) {
  const status = flightStatus(flight.verticalSpeed);
  const statusClass = status === 'Descending' ? 'descending' : status === 'Climbing' ? 'climbing' : '';
  const positionTime = flight.observedAt ? new Date(flight.observedAt).toISOString().slice(11, 19) + ' UTC' : 'Unavailable';
  return <div className="flight-details">
    <div className="flight-details-heading"><strong>{flight.callsign}</strong><span className={statusClass}>{status}</span></div>
    <p className="flight-identity">ICAO24 · {flight.id.toUpperCase()}</p>
    {stale && <p className="flight-stale">Feed interrupted · Last received position</p>}
    <dl>
      <div><dt>From</dt><dd>Unavailable in live feed</dd></div>
      <div><dt>To</dt><dd>Unavailable in live feed</dd></div>
      <div><dt>Latitude</dt><dd>{flight.latitude.toFixed(5)}°</dd></div>
      <div><dt>Longitude</dt><dd>{flight.longitude.toFixed(5)}°</dd></div>
      <div><dt>Distance to RBA</dt><dd>{flight.distanceNm.toFixed(2)} NM <span>({(flight.distanceNm * 1.852).toFixed(2)} km)</span></dd></div>
      <div><dt>Ground speed</dt><dd>{flight.speed === null ? 'Unavailable' : `${flight.speed.toLocaleString()} kt · ${Math.round(flight.speed * 1.852)} km/h`}</dd></div>
      <div><dt>Altitude (barometric)</dt><dd>{flight.altitude === null ? 'Unavailable' : `${flight.altitude.toLocaleString()} ft`}</dd></div>
      <div><dt>Vertical speed</dt><dd>{flight.verticalSpeed === null ? 'Unavailable' : `${flight.verticalSpeed > 0 ? '+' : ''}${flight.verticalSpeed.toLocaleString()} ft/min`}</dd></div>
      <div><dt>Position reported</dt><dd>{positionTime}</dd></div>
    </dl>
    <p className="flight-details-note">Straight-line distance to airport reference point, based on the reported position.</p>
  </div>;
}
