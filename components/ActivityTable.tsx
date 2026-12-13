'use client';
import { useEffect, useState } from 'react';
type Visit = { id: string; aircraft: string; callsign: string; registration: string | null; firstObserved: string; lastObserved: string; estimatedSeconds: number; status: string; altitudeFt: number; speedKt: number | null; latitude: number; longitude: number; distanceNm: number };
export default function ActivityTable() {
  const [day, setDay] = useState(new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<{ visits: Visit[]; lastCollectedAt?: string; error?: string }>({ visits: [] });
  useEffect(() => {
    let stopped = false;
    async function refresh() { try { const r = await fetch(`/api/activity?day=${day}`, { cache: 'no-store' }); const body = await r.json(); if (!stopped) setData({ ...body, visits: body.visits ?? [] }); } catch { if (!stopped) setData(d => ({ ...d, error: 'Unable to read local records.' })); } }
    refresh(); const timer = setInterval(refresh, 20000); return () => { stopped = true; clearInterval(timer); };
  }, [day]);
  const total = data.visits.reduce((sum, v) => sum + v.estimatedSeconds, 0);
  const stale = data.lastCollectedAt && Date.now() - Date.parse(data.lastCollectedAt) > 90000;
  const time = (value: string) => new Date(value).toISOString().slice(11, 19);
  return <section className="activity-panel"><div className="activity-heading"><div><h2>Arrival activity</h2><p>Starts descending below 3,000 ft · Within 65 NM · Ends at 0 kt · Runway-use proxy · UTC days</p></div><div className="activity-actions"><label>Day <input type="date" value={day} onChange={e => { if (e.target.value) setDay(e.target.value); }} /></label><a href={`/api/activity?day=${day}&format=csv`}>Download CSV</a></div></div>
    <div className="activity-summary">{data.visits.length} visits · {(total / 60).toFixed(1)} aircraft-minutes{data.lastCollectedAt && <span> · Last collection {time(data.lastCollectedAt)} UTC</span>}</div>
    {(data.error || stale) && <p className="feed-error">{data.error ?? 'Collector has not updated recently. Recorded durations are frozen.'}</p>}
    <div className="activity-scroll"><table><thead><tr>{['Aircraft / callsign','Registration','First seen UTC','Last seen UTC','Estimated duration','Status','Altitude ft','Speed kt','Latitude','Longitude','Distance NM'].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{data.visits.map(v => <tr key={v.id}><td><strong>{v.callsign}</strong><br />{v.aircraft}</td><td>{v.registration ?? '—'}</td><td>{time(v.firstObserved)}</td><td>{time(v.lastObserved)}</td><td>{(v.estimatedSeconds / 60).toFixed(2)} min</td><td>{v.status}</td><td>{v.altitudeFt.toLocaleString()}</td><td>{v.speedKt ?? '—'}</td><td>{v.latitude.toFixed(5)}</td><td>{v.longitude.toFixed(5)}</td><td>{v.distanceNm.toFixed(2)}</td></tr>)}{!data.visits.length && <tr><td colSpan={11}>No qualifying observations recorded for this day.</td></tr>}</tbody></table></div><p className="feed-note">Durations accumulate only between fresh qualifying observations at most 60 seconds apart. A fresh 0 kt report ends the visit; unknown speed pauses tracking. Missing positions create gaps; short visits can be missed. Altitude is barometric. One aircraft can have several visits.</p></section>;
}
