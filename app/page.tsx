import ActivityTable from "@/components/ActivityTable";
import TrafficDashboard from "@/components/TrafficDashboard";
import { AIRPORT, RADIUS_NM } from "@/lib/airport";

export default function Home() {
  return (
    <main>
      <header className="topbar"><a className="brand" href="/" aria-label="RBA monitor home"><span className="brand-icon">✈</span> RBA<span className="brand-light"> / airspace</span></a><span className="stage">AIRSPACE MONITOR</span></header>
      <section className="heading"><div><p className="eyebrow">MOROCCO · {AIRPORT.icao}</p><h1>{AIRPORT.name}</h1><p className="subtitle">A clear view of the airspace around Rabat.</p></div><div className="radius"><strong>{RADIUS_NM} <span>NM</span></strong><span>Monitoring radius</span></div></section>
      <TrafficDashboard /><ActivityTable /><footer className="page-footer">Rabat–Salé airspace monitor <span>Flight positions · adsb.fi</span></footer>
    </main>
  );
}
