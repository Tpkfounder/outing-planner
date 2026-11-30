"use client";
// Small map for the plan view: start, destination and backup (spec section 10).
import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Polyline, TileLayer, Tooltip } from "react-leaflet";

export type MapPoint = { lat: number; lon: number; label: string; kind: "start" | "destination" | "backup" };

const STYLE = {
  start: { fillColor: "#171717", radius: 6 },
  destination: { fillColor: "#059669", radius: 9 },
  backup: { fillColor: "#a3a3a3", radius: 7 },
} as const;

export default function PlanMap({ points }: { points: MapPoint[] }) {
  const lats = points.map((p) => p.lat);
  const lons = points.map((p) => p.lon);
  // Center on the points and pick a zoom that fits them (Leaflet's initial `bounds` can
  // fit before the container has its final size, which zooms out too far).
  const center: [number, number] = [(Math.min(...lats) + Math.max(...lats)) / 2, (Math.min(...lons) + Math.max(...lons)) / 2];
  const span = Math.max(Math.max(...lats) - Math.min(...lats), (Math.max(...lons) - Math.min(...lons)) * 0.75, 0.05);
  const zoom = Math.max(5, Math.min(12, Math.floor(Math.log2(180 / span)) - 1));
  const start = points.find((p) => p.kind === "start");
  const dest = points.find((p) => p.kind === "destination");
  return (
    <MapContainer center={center} zoom={zoom} className="h-64 w-full rounded-lg" scrollWheelZoom={false}>
      <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
      {start && dest && <Polyline positions={[[start.lat, start.lon], [dest.lat, dest.lon]]} pathOptions={{ color: "#171717", weight: 1.5, dashArray: "4 6" }} />}
      {points.map((p) => (
        <CircleMarker key={`${p.kind}-${p.label}`} center={[p.lat, p.lon]} radius={STYLE[p.kind].radius} pathOptions={{ color: "#fff", weight: 2, fillColor: STYLE[p.kind].fillColor, fillOpacity: 1 }}>
          <Tooltip permanent={p.kind !== "backup"} direction="top" offset={[0, -6]}>
            {p.label}
          </Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
