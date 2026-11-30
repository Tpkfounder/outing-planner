// Read helpers for locations. Shared by /api/locations and the Explore page.
import { asc, eq } from "drizzle-orm";
import { db, schema } from "./db/client";

import type { LocationType } from "./activities";

export type MapLocation = {
  id: number;
  slug: string;
  name: string;
  type: LocationType;
  state: string;
  region: string;
  lat: number;
  lon: number;
  elevationBaseFt: number | null;
  elevationSummitFt: number | null;
  managingAgency: string | null;
  officialMapUrl: string | null;
  websiteUrl: string | null;
  verified: boolean;
  tags: string[];
  ski: {
    verticalFt: number | null;
    trailCount: number | null;
    liftCount: number | null;
    passAffiliations: string[];
  } | null;
  /** Hike routes (trailheads) or road routes (ride starts). */
  routes: {
    routeName: string;
    distanceMi: number;
    elevationGainFt: number;
    difficulty: string;
    /** Hikes: "sheltered" | "partial" | "above_treeline". Rides: null. */
    exposure: string | null;
    /** Rides: "paved" | "mostly_paved". Hikes: null. */
    surface: string | null;
    routeType: string;
  }[];
};

export async function getMapLocations(): Promise<MapLocation[]> {
  const locs = await db
    .select()
    .from(schema.locations)
    .where(eq(schema.locations.isActive, true))
    .orderBy(asc(schema.locations.name));
  const ski = await db.select().from(schema.skiDetails);
  const hikeRoutes = await db.select().from(schema.hikeDetails);
  const rideRoutes = await db.select().from(schema.rideDetails);
  const routes = [
    ...hikeRoutes.map((r) => ({ ...r, surface: null })),
    ...rideRoutes.map((r) => ({ ...r, exposure: null })),
  ];

  const skiById = new Map(ski.map((s) => [s.locationId, s]));
  return locs.map((l) => {
    const s = skiById.get(l.id);
    return {
      id: l.id,
      slug: l.slug,
      name: l.name,
      type: l.type,
      state: l.state,
      region: l.region,
      lat: l.lat,
      lon: l.lon,
      elevationBaseFt: l.elevationBaseFt,
      elevationSummitFt: l.elevationSummitFt,
      managingAgency: l.managingAgency,
      officialMapUrl: l.officialMapUrl,
      websiteUrl: l.websiteUrl,
      verified: l.verified,
      tags: l.tags,
      ski: s
        ? {
            verticalFt: s.verticalFt,
            trailCount: s.trailCount,
            liftCount: s.liftCount,
            passAffiliations: s.passAffiliations,
          }
        : null,
      routes: routes
        .filter((r) => r.locationId === l.id)
        .map((r) => ({
          routeName: r.routeName,
          distanceMi: r.distanceMi,
          elevationGainFt: r.elevationGainFt,
          difficulty: r.difficulty,
          exposure: r.exposure,
          surface: r.surface,
          routeType: r.routeType,
        })),
    };
  });
}
