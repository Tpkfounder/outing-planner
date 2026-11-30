import { Suspense } from "react";
import { connection } from "next/server";
import ExploreMap from "@/components/ExploreMap";
import { getMapLocations } from "@/lib/locations";

export const metadata = { title: "Explore · Outing Planner" };

async function MapWithData() {
  await connection(); // read the database at request time
  const locations = await getMapLocations();
  return (
    <div className="min-h-0 flex-1">
      <ExploreMap locations={locations} />
    </div>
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
