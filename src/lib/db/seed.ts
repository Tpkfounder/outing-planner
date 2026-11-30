// Loads data/seed/*.json into the database. Safe to re-run: it clears and reloads
// the seeded tables (locations, ski_details, hike_details, food_stops) and makes sure
// the default local user exists. It does not touch plans or history.
// Run: npm run db:seed
import fs from "node:fs";
import path from "node:path";
import { db, schema } from "./client";
import { DEFAULT_HOME } from "../config";
import {
  foodStopsFile,
  rideStartsFile,
  skiAreasFile,
  trailheadsFile,
  type RideStartSeed,
  type SkiAreaSeed,
  type TrailheadSeed,
} from "./seedSchema";

const SEED_DIR = path.join(process.cwd(), "data", "seed");
const read = (f: string): unknown => JSON.parse(fs.readFileSync(path.join(SEED_DIR, f), "utf8"));

function locationRow(
  l: SkiAreaSeed | TrailheadSeed | RideStartSeed,
  type: "ski_area" | "trailhead" | "ride_start",
) {
  return {
    slug: l.slug,
    name: l.name,
    type,
    state: l.state,
    region: l.region,
    lat: l.lat,
    lon: l.lon,
    elevationBaseFt: l.elevation_base_ft,
    elevationSummitFt: l.elevation_summit_ft,
    managingAgency: l.managing_agency,
    officialMapUrl: l.official_map_url,
    websiteUrl: l.website_url,
    parkingNotes: l.parking_notes,
    passOrPermitNotes: l.pass_or_permit_notes,
    tags: l.tags,
    isActive: l.is_active,
    verified: l.verified,
  };
}

async function main() {
  const ski = skiAreasFile.parse(read("ski_areas.json"));
  const hikes = trailheadsFile.parse(read("hikes.json"));
  const rides = rideStartsFile.parse(read("rides.json"));
  const food = foodStopsFile.parse(read("food_stops.json"));

  await db.transaction(async (tx) => {
    await tx.delete(schema.foodStops);
    await tx.delete(schema.rideDetails);
    await tx.delete(schema.hikeDetails);
    await tx.delete(schema.skiDetails);
    await tx.delete(schema.locations);

    const idBySlug = new Map<string, number>();

    for (const a of ski) {
      const [row] = await tx.insert(schema.locations).values(locationRow(a, "ski_area")).returning({ id: schema.locations.id });
      idBySlug.set(a.slug, row.id);
      await tx.insert(schema.skiDetails).values({
        locationId: row.id,
        verticalFt: a.ski.vertical_ft,
        trailCount: a.ski.trail_count,
        liftCount: a.ski.lift_count,
        snowmakingPct: a.ski.snowmaking_pct,
        typicalOpenHour: a.ski.typical_open_hour,
        typicalCloseHour: a.ski.typical_close_hour,
        passAffiliations: a.ski.pass_affiliations,
        terrainMix: a.ski.terrain_mix,
      });
    }

    for (const t of hikes) {
      const [row] = await tx.insert(schema.locations).values(locationRow(t, "trailhead")).returning({ id: schema.locations.id });
      idBySlug.set(t.slug, row.id);
      for (const r of t.routes) {
        await tx.insert(schema.hikeDetails).values({
          locationId: row.id,
          routeName: r.route_name,
          distanceMi: r.distance_mi,
          elevationGainFt: r.elevation_gain_ft,
          routeType: r.route_type,
          difficulty: r.difficulty,
          exposure: r.exposure,
          summitElevationFt: r.summit_elevation_ft,
          seasonalNotes: r.seasonal_notes,
        });
      }
    }

    for (const s of rides) {
      const [row] = await tx.insert(schema.locations).values(locationRow(s, "ride_start")).returning({ id: schema.locations.id });
      idBySlug.set(s.slug, row.id);
      for (const r of s.routes) {
        await tx.insert(schema.rideDetails).values({
          locationId: row.id,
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
        });
      }
    }

    for (const f of food) {
      await tx.insert(schema.foodStops).values({
        name: f.name,
        lat: f.lat,
        lon: f.lon,
        nearLocationIds: f.near_slugs.map((s) => {
          const id = idBySlug.get(s);
          if (id === undefined) throw new Error(`food stop ${f.name}: unknown slug ${s}`);
          return id;
        }),
        kind: f.kind,
        notes: f.notes,
      });
    }

    // Single local user until Milestone 5 (section 3).
    const existing = await tx.select({ id: schema.users.id }).from(schema.users).limit(1);
    if (existing.length === 0) {
      await tx.insert(schema.users).values({
        name: "Owner",
        homeLabel: DEFAULT_HOME.label,
        homeLat: DEFAULT_HOME.lat,
        homeLon: DEFAULT_HOME.lon,
      });
    }
  });

  console.log(`Seeded ${ski.length} ski areas, ${hikes.length} trailheads, ${rides.length} ride starts, ${food.length} food stops.`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
