"use client";
// Leaflet touches `window`, so the map only renders in the browser.
import dynamic from "next/dynamic";
import type { MapLocation } from "@/lib/locations";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-neutral-500">Loading map…</div>,
});

export default function ExploreMap({ locations }: { locations: MapLocation[] }) {
  return <MapView locations={locations} />;
}
