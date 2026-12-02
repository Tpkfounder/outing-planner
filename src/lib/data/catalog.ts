// The location catalog, built from data/seed/*.json at build time (spec 3a: no database).
// Ids are assigned in file order: ski areas, then trailheads, then ride starts.
import skiJson from "../../../data/seed/ski_areas.json";
import hikesJson from "../../../data/seed/hikes.json";
import ridesJson from "../../../data/seed/rides.json";
import foodJson from "../../../data/seed/food_stops.json";
import type { Closure, EngineLocation, FoodStop, HikeRoute, RideRoute } from "../engine/types";
import type { FoodStopSeed, RideStartSeed, SkiAreaSeed, TrailheadSeed } from "./seedSchema";

export type CatalogLocation = EngineLocation & {
  managingAgency: string | null;
  verified: boolean;
  skiStats: { verticalFt: number | null; trailCount: number | null; liftCount: number | null } | null;
  hikeRoutes: HikeRoute[];
  rideRoutes: RideRoute[];
};

const ski = skiJson as SkiAreaSeed[];
const hikes = hikesJson as unknown as TrailheadSeed[];
const rides = ridesJson as unknown as RideStartSeed[];
const food = foodJson as FoodStopSeed[];

const closures = (cs: { from: string; to: string; what: string; effect: "closed" | "extra_miles"; extra_miles?: number }[] | undefined): Closure[] =>
  (cs ?? []).map((c) => ({ from: c.from, to: c.to, what: c.what, effect: c.effect, extraMiles: c.extra_miles }));

let nextId = 1;
let routeId = 1;

function base(l: SkiAreaSeed | TrailheadSeed | RideStartSeed, type: EngineLocation["type"]) {
  return {
    id: nextId++,
    slug: l.slug,
    name: l.name,
    type,
    state: l.state,
    region: l.region,
    lat: l.lat,
    lon: l.lon,
    elevationBaseFt: l.elevation_base_ft ?? 0,
    elevationSummitFt: l.elevation_summit_ft,
    tags: l.tags,
    isActive: l.is_active ?? true,
    parkingNotes: l.parking_notes,
    passOrPermitNotes: l.pass_or_permit_notes,
    officialMapUrl: l.official_map_url,
    websiteUrl: l.website_url,
    managingAgency: l.managing_agency,
    verified: l.verified,
  };
}

export const LOCATIONS: CatalogLocation[] = [
  ...ski.map((a) => ({
    ...base(a, "ski_area"),
    ski: {
      verticalFt: a.ski.vertical_ft,
      typicalOpenHour: a.ski.typical_open_hour,
      typicalCloseHour: a.ski.typical_close_hour,
      passAffiliations: a.ski.pass_affiliations,
    },
    skiStats: { verticalFt: a.ski.vertical_ft, trailCount: a.ski.trail_count, liftCount: a.ski.lift_count },
    hikeRoutes: [],
    rideRoutes: [],
  })),
  ...hikes.map((t) => ({
    ...base(t, "trailhead"),
    ski: null,
    skiStats: null,
    hikeRoutes: t.routes.map(
      (r): HikeRoute => ({
        kind: "hike",
        id: routeId++,
        routeName: r.route_name,
        distanceMi: r.distance_mi,
        elevationGainFt: r.elevation_gain_ft,
        routeType: r.route_type,
        difficulty: r.difficulty,
        exposure: r.exposure,
        summitElevationFt: r.summit_elevation_ft,
        seasonalNotes: r.seasonal_notes,
        closures: closures(r.closures),
      }),
    ),
    rideRoutes: [],
  })),
  ...rides.map((s) => ({
    ...base(s, "ride_start"),
    ski: null,
    skiStats: null,
    hikeRoutes: [],
    rideRoutes: s.routes.map(
      (r): RideRoute => ({
        kind: "ride",
        id: routeId++,
        routeName: r.route_name,
        distanceMi: r.distance_mi,
        elevationGainFt: r.elevation_gain_ft,
        routeType: r.route_type,
        difficulty: r.difficulty,
        surface: r.surface,
        traffic: r.traffic,
        outboundHeadingDeg: r.outbound_heading_deg,
        maxElevationFt: r.max_elevation_ft,
        seasonalNotes: r.seasonal_notes,
        closures: closures(r.closures),
      }),
    ),
  })),
];

const bySlug = new Map(LOCATIONS.map((l) => [l.slug, l]));
export const locationBySlug = (slug: string) => bySlug.get(slug) ?? null;

/** Highest point for summit-adjusted weather: summit, else the highest route point. */
export function highPointFt(l: CatalogLocation): number {
  if (l.elevationSummitFt !== null) return l.elevationSummitFt;
  const tops = [...l.hikeRoutes.map((r) => r.summitElevationFt ?? 0), ...l.rideRoutes.map((r) => r.maxElevationFt ?? 0)];
  return Math.max(l.elevationBaseFt, ...tops);
}

export function foodStopsNear(slug: string): FoodStop[] {
  return food.filter((f) => f.near_slugs.includes(slug)).map((f) => ({ name: f.name, kind: f.kind, notes: f.notes, lat: f.lat, lon: f.lon }));
}
