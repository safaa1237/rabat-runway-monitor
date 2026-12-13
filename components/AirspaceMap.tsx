"use client";

import { Circle, CircleMarker, MapContainer, Marker, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import { divIcon } from "leaflet";
import { useEffect } from "react";
import FlightDetails from "./FlightDetails";
import { type Flight } from "@/lib/flights";
import { AIRPORT, RADIUS_METERS, RADIUS_NM } from "@/lib/airport";

function Recenter() {
  const map = useMap();
  return <button className="recenter" onClick={() => map.setView([AIRPORT.latitude, AIRPORT.longitude], 8)}>Center on RBA</button>;
}

function FocusFlight({ flight }: { flight?: Flight }) {
  const map = useMap();
  useEffect(() => { if (flight) map.setView([flight.latitude, flight.longitude], Math.max(map.getZoom(), 10)); }, [flight?.id, map]);
  return null;
}
function planeIcon(flight: Flight, stale: boolean) {
  const color = flight.verticalSpeed === null || flight.verticalSpeed === 0 ? '#52677b' : flight.verticalSpeed < 0 ? '#d93742' : '#12814e';
  return divIcon({ className: 'plane-marker', iconSize: [36, 36], iconAnchor: [18, 18], html: `<svg aria-hidden="true" viewBox="0 0 32 32" width="36" height="36" style="transform:rotate(${flight.heading}deg);opacity:${stale ? .5 : 1};filter:drop-shadow(0 1px 2px #fff)"><path d="M16 2c-1 0-2 2-2 4v6L3 20v3l11-4v7l-4 3v2l6-2 6 2v-2l-4-3v-7l11 4v-3l-11-8V6c0-2-1-4-2-4Z" fill="${color}" stroke="white" stroke-width="1"/></svg>` });
}
export default function AirspaceMap({ flights, stale, selected, onSelect }: { flights: Flight[]; stale: boolean; selected: string | null; onSelect: (id: string) => void }) {
  const center: [number, number] = [AIRPORT.latitude, AIRPORT.longitude];
  return (
    <MapContainer center={center} zoom={8} className="map" scrollWheelZoom aria-label="Map of Rabat–Salé Airport and its 65 nautical mile monitoring radius">
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <Circle center={center} radius={RADIUS_METERS} pathOptions={{ color: "#15856f", weight: 2, dashArray: "7 7", fillColor: "#15856f", fillOpacity: 0.06 }} />
      <CircleMarker center={center} radius={7} pathOptions={{ color: "#fff", weight: 3, fillColor: "#126b59", fillOpacity: 1 }}>
        <Popup><strong>{AIRPORT.name}</strong><br />{AIRPORT.iata} / {AIRPORT.icao}<br />Monitoring radius: {RADIUS_NM} NM</Popup>
      </CircleMarker>
      {flights.map(flight => <Marker key={flight.id} position={[flight.latitude, flight.longitude]} icon={planeIcon(flight, stale)} eventHandlers={{ click: () => onSelect(flight.id) }}>
        <Tooltip className="flight-tooltip" direction="auto" opacity={1} offset={[12, 0]}><FlightDetails flight={flight} stale={stale} /></Tooltip>
        <Popup className="flight-popup" minWidth={290} maxWidth={340}><FlightDetails flight={flight} stale={stale} /></Popup>
      </Marker>)}
      <FocusFlight flight={flights.find(flight => flight.id === selected)} />
      <Recenter />
    </MapContainer>
  );
}
