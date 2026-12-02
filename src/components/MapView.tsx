"use client";
// Leaflet map of all locations. Loaded client-side only (see ExploreMap.tsx).
import "leaflet/dist/leaflet.css";
import { useState } from "react";
import { Circle, CircleMarker, MapContainer, Popup, TileLayer, Tooltip, useMap } from "react-leaflet";
import { lastPosition, locateMe, type Position } from "@/lib/location";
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

/** "Locate me" button + blue dot for your current position (owner request 2026-12-02). */
function YouAreHere() {
  const map = useMap();
  const [pos, setPos] = useState<Position | null>(() => lastPosition());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function locate() {
    setBusy(true);
    setError(null);
    try {
      const p = await locateMe();
      setPos(p);
      map.flyTo([p.lat, p.lon], Math.max(map.getZoom(), 9));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't get your location.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      {pos && (
        <>
          <Circle center={[pos.lat, pos.lon]} radius={Math.min(pos.accuracyM, 3000)} pathOptions={{ color: "#171717", weight: 1, fillOpacity: 0.06 }} />
          <CircleMarker center={[pos.lat, pos.lon]} radius={8} pathOptions={{ color: "#fff", weight: 3, fillColor: "#171717", fillOpacity: 1 }}>
            <Tooltip permanent direction="top" offset={[0, -8]}>
              You are here
            </Tooltip>
          </CircleMarker>
        </>
      )}
      <div className="leaflet-top leaflet-right">
        <div className="leaflet-control flex flex-col items-end gap-1">
          <button
            type="button"
            onClick={locate}
            disabled={busy}
            className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm font-medium shadow-sm disabled:opacity-60"
          >
            {busy ? "Locating…" : "📍 Locate me"}
          </button>
          {error && <p className="max-w-56 rounded bg-white px-2 py-1 text-xs text-red-700 shadow-sm">{error}</p>}
        </div>
      </div>
    </>
  );
}

export default function MapView({ locations }: { locations: MapLocation[] }) {
  return (
    <MapContainer center={[MAP_DEFAULT.lat, MAP_DEFAULT.lon]} zoom={MAP_DEFAULT.zoom} className="h-full w-full" scrollWheelZoom>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <YouAreHere />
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
