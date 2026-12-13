"use client";
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { flightColorClass, flightStatus, type FlightSnapshot } from '@/lib/flights';
const AirspaceMap = dynamic(() => import('./AirspaceMap'), { ssr: false, loading: () => <div className="map-loading">Loading airport map…</div> });
export default function TrafficDashboard() {
  const [snapshot, setSnapshot] = useState<FlightSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    async function refresh() {
      let retryMs = 20000;
      try {
        const response = await fetch('/api/flights', { cache: 'no-store', signal: controller.signal });
        const retryAfter = Number(response.headers.get('Retry-After'));
        if (Number.isFinite(retryAfter) && retryAfter > 0) retryMs = Math.max(20000, retryAfter * 1000);
        const body = await response.json().catch(() => ({ error: `Flight API returned HTTP ${response.status}. Check the Vercel function logs.` }));
        if (!response.ok) throw new Error(body.error ?? 'Unable to load flight data.');
        if (!stopped) { setSnapshot(body); setError(null); }
      } catch (e) { if (!stopped) setError(e instanceof Error ? e.message : 'Unable to load flight data.'); }
      finally { if (!stopped) timer = setTimeout(refresh, retryMs); }
    }
    refresh();
    return () => { stopped = true; controller.abort(); clearTimeout(timer); };
  }, []);
  const flights = snapshot?.flights ?? [];
  const status = error ? snapshot ? 'Feed interrupted' : 'Not connected' : snapshot ? 'Live · 20s refresh' : 'Connecting…';
  return <section className="workspace" aria-label="Airport monitoring dashboard">
    <div className="map-panel"><div className="panel-heading"><h2>Airspace map</h2><span className={`badge ${error ? 'muted' : ''}`}>{status}</span></div>
      <div className="map-wrap"><AirspaceMap flights={flights} stale={!!error} selected={selected} onSelect={setSelected} /></div>
      <div className="map-footer"><span><i className="legend-circle" />65 NM boundary</span><span className="flight-legend"><b className="descending">✈ Descending below 6,000 ft</b><b className="climbing">✈ Climbing</b><b>✈ Other / unknown</b></span></div>
    </div>
    <aside><div className="side-heading"><span className="eyebrow">AIRCRAFT</span><span className="badge muted">{flights.length} in range</span></div>
      <div aria-live="polite">{error && <p className="feed-error" role="status">{error}{snapshot && ' Showing last received positions.'}</p>}
      {!error && !snapshot && <p className="feed-note">Connecting to adsb.fi…</p>}
      {snapshot && !flights.length && !error && <p className="feed-note">No aircraft reported within 65 NM.</p>}</div>
      <div className="flight-list">{flights.map(flight => <button key={flight.id} className={`flight-row ${selected === flight.id ? 'selected' : ''}`} onClick={() => setSelected(flight.id)}><span><strong>{flight.callsign}</strong><small>{flight.registration ?? 'Registration unavailable'} · {flight.distanceNm.toFixed(1)} NM</small></span><span className={flightColorClass(flight)}>{flightStatus(flight.verticalSpeed)}<small>{flight.altitude === null ? 'Altitude unknown' : `${flight.altitude.toLocaleString()} ft`}</small></span></button>)}</div>
      <div className="airport-details"><h3>Flight positions · <a href="https://adsb.fi" target="_blank" rel="noreferrer">adsb.fi</a></h3><p className="feed-note">All aircraft reported within 65 NM, including overflights. Labels show callsign and barometric flight level (hundreds of feet). Trails show up to 30 minutes observed while this map is open; gaps break the line. Red marks descending aircraft below 6,000 ft; green marks climbing aircraft. Other aircraft are neutral.</p><p className="feed-note">{snapshot ? `Last received: ${new Date(snapshot.fetchedAt).toLocaleTimeString()}` : 'Waiting for the first update.'}</p></div>
    </aside>
  </section>;
}
