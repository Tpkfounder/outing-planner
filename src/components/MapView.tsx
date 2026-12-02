"use client";
// Leaflet map of all locations. Loaded client-side only (see ExploreMap.tsx).
import "leaflet/dist/leaflet.css";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import type { MapLocation } from "@/lib/data/mapLocations";
import { BASE_PATH, MAP_DEFAULT } from "@/lib/config";
import { activityForType } from "@/lib/activities";

const fmt = (n: number | null, unit = "") => (n === null ? "—" : `${n.toLocaleString()}${unit}`);

function PopupBody({ loc }: { loc: MapLocation }) {
  return (
    <div className="space-y-1 text-[13px] leading-snug">
      <div className="text-sm font-semibold">{loc.name}</div>
      <div className="text-neutral-600">
        {loc.region}, {loc.state}
        {loc.managingAgency ? ` · ${loc.managingAgency}` : ""}
      </div>
      <div className="text-neutral-600">{activityForType(loc.type).label}</div>
      {loc.type === "ride_start" ? (
        <div>Start elevation {fmt(loc.elevationBaseFt, " ft")}</div>
      ) : (
        <div>
          Base {fmt(loc.elevationBaseFt, " ft")} · Summit {fmt(loc.elevationSummitFt, " ft")}
        </div>
      )}
      {loc.ski && (
        <div>
          Vertical {fmt(loc.ski.verticalFt, " ft")} · {fmt(loc.ski.trailCount)} trails · {fmt(loc.ski.liftCount)} lifts
          {loc.ski.passAffiliations.length > 0 && <> · {loc.ski.passAffiliations.join(", ")}</>}
        </div>
      )}
      {loc.routes.map((r) => (
        <div key={r.routeName}>
          <span className="font-medium">{r.routeName}</span>: {r.distanceMi} mi, {r.elevationGainFt.toLocaleString()} ft{" "}
          {loc.type === "ride_start" ? "climbing" : "gain"}, {r.difficulty.replace("_", " ")}
          {r.exposure === "above_treeline" && " · above treeline"}
          {r.surface === "mostly_paved" && " · some unpaved"}
        </div>
      ))}
      <div className="flex gap-3 pt-1">
        {loc.websiteUrl && (
          <a href={loc.websiteUrl} target="_blank" rel="noreferrer">
            Website
          </a>
        )}
        <a href={`${BASE_PATH}/debug/?slug=${loc.slug}`}>Conditions</a>
        {loc.officialMapUrl && (
          <a href={loc.officialMapUrl} target="_blank" rel="noreferrer">
            Official map
          </a>
        )}
      </div>
      {!loc.verified && <div className="text-amber-700">Some details not yet verified</div>}
    </div>
  );
}

export default function MapView({ locations }: { locations: MapLocation[] }) {
  return (
    <MapContainer center={[MAP_DEFAULT.lat, MAP_DEFAULT.lon]} zoom={MAP_DEFAULT.zoom} className="h-full w-full" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {locations.map((loc) => (
        <CircleMarker
          key={loc.id}
          center={[loc.lat, loc.lon]}
          radius={7}
          pathOptions={{ color: "#fff", weight: 1.5, fillColor: activityForType(loc.type).color, fillOpacity: 0.9 }}
        >
          <Popup>
            <PopupBody loc={loc} />
          </Popup>
        </CircleMarker>
      ))}
    </MapContainer>
  );
}
