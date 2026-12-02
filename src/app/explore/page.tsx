import ExploreMap from "@/components/ExploreMap";
import { getMapLocations } from "@/lib/data/mapLocations";
import Link from "next/link";

export const metadata = { title: "Map · Outing Planner" };

export default function ExplorePage() {
  return (
    <main className="flex h-dvh flex-col">
      <header className="flex items-center justify-between border-b border-neutral-200 px-4 py-3">
        <h1 className="text-lg font-semibold">Map</h1>
        <Link href="/" className="text-sm text-neutral-600 hover:text-neutral-900">
          Home
        </Link>
      </header>
      <div className="min-h-0 flex-1">
        <ExploreMap locations={getMapLocations()} />
      </div>
    </main>
  );
}
