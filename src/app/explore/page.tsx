import { Suspense } from "react";
import { connection } from "next/server";
import ExploreMap from "@/components/ExploreMap";
import { getMapLocations } from "@/lib/locations";

export const metadata = { title: "Explore · Outing Planner" };

async function MapWithData() {
  await connection(); // read the database at request time
  const locations = await getMapLocations();
  const ski = locations.filter((l) => l.type === "ski_area").length;
  const hikes = locations.length - ski;
  return (
    <>
      <div className="flex items-center gap-4 px-4 py-2 text-sm text-neutral-600">
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-blue-600" /> {ski} ski areas
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-green-600" /> {hikes} trailheads
        </span>
      </div>
      <div className="min-h-0 flex-1">
        <ExploreMap locations={locations} />
      </div>
    </>
  );
}

export default function ExplorePage() {
  return (
    <main className="flex h-dvh flex-col">
      <header className="border-b border-neutral-200 px-4 py-3">
        <h1 className="text-lg font-semibold">Explore</h1>
      </header>
      <Suspense fallback={<div className="p-4 text-sm text-neutral-500">Loading locations…</div>}>
        <MapWithData />
      </Suspense>
    </main>
  );
}
