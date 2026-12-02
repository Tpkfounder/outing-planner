"use client";
// Explore map with an activity switch. Leaflet touches `window`, so the map itself
// only renders in the browser.
import { useState } from "react";
import dynamic from "next/dynamic";
import type { MapLocation } from "@/lib/data/mapLocations";
import { ACTIVITIES, type ActivityKey } from "@/lib/activities";

const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-sm text-neutral-500">Loading map…</div>,
});

export default function ExploreMap({ locations }: { locations: MapLocation[] }) {
  // Which activities are shown. All on by default; tap one to toggle it.
  const [shown, setShown] = useState<Set<ActivityKey>>(() => new Set(ACTIVITIES.map((a) => a.key)));

  const toggle = (key: ActivityKey) =>
    setShown((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const visibleTypes = new Set(ACTIVITIES.filter((a) => shown.has(a.key)).map((a) => a.type));
  const visible = locations.filter((l) => visibleTypes.has(l.type));

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center gap-2 px-4 py-2" role="group" aria-label="Activities shown on the map">
        {ACTIVITIES.map((a) => {
          const on = shown.has(a.key);
          const count = locations.filter((l) => l.type === a.type).length;
          return (
            <button
              key={a.key}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(a.key)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors ${
                on ? "border-neutral-900 bg-neutral-900 text-white" : "border-neutral-300 text-neutral-500"
              }`}
            >
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: a.color, opacity: on ? 1 : 0.4 }} />
              {a.label}
              <span className={on ? "text-neutral-300" : "text-neutral-400"}>{count}</span>
            </button>
          );
        })}
      </div>
      <div className="min-h-0 flex-1">
        <MapView locations={visible} />
      </div>
    </div>
  );
}
