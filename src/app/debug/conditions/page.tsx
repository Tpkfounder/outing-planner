import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { asc } from "drizzle-orm";
import { db, schema } from "@/lib/db/client";
import { activityForType } from "@/lib/activities";

export const metadata = { title: "Conditions debug · Outing Planner" };

async function LocationList() {
  await connection();
  const locs = await db
    .select({ slug: schema.locations.slug, name: schema.locations.name, type: schema.locations.type, region: schema.locations.region })
    .from(schema.locations)
    .orderBy(asc(schema.locations.type), asc(schema.locations.name));
  return (
    <ul className="mt-4 grid gap-x-6 gap-y-1 sm:grid-cols-2">
      {locs.map((l) => (
        <li key={l.slug} className="text-sm">
          <Link href={`/debug/conditions/${l.slug}`} className="underline underline-offset-2">
            {l.name}
          </Link>{" "}
          <span className="text-neutral-500">
            · {activityForType(l.type).label} · {l.region}
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function ConditionsIndex() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-6">
      <h1 className="text-xl font-semibold">Conditions debug</h1>
      <p className="mt-1 text-sm text-neutral-600">Raw and normalized 7-day data for each seeded location.</p>
      <Suspense fallback={<p className="mt-4 text-sm text-neutral-500">Loading…</p>}>
        <LocationList />
      </Suspense>
    </main>
  );
}
