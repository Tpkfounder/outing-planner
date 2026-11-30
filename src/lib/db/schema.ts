// Drizzle schema (SQLite for dev). Field names follow PROJECT_SPEC.md section 5.
// NOTE: when moving to Postgres, this file gets a pgTable twin; queries stay the same.
import { sql } from "drizzle-orm";
import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const createdAt = () =>
  text("created_at")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`); // stored in UTC

const jsonArray = (name: string) =>
  text(name, { mode: "json" }).$type<string[]>().notNull().default(sql`'[]'`);

// ---------- users ----------
export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  homeLabel: text("home_label").notNull(),
  homeLat: real("home_lat").notNull(),
  homeLon: real("home_lon").notNull(),
  maxDriveMinutesDefault: integer("max_drive_minutes_default").notNull().default(150),
  units: text("units", { enum: ["imperial", "metric"] }).notNull().default("imperial"),
  passes: jsonArray("passes"), // "Ikon", "Epic", "Indy" (Settings screen, section 10)
  planTier: text("plan_tier", { enum: ["free", "pro"] }).notNull().default("free"), // section 11
  createdAt: createdAt(),
});

// ---------- locations ----------
export const locations = sqliteTable("locations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  type: text("type", { enum: ["ski_area", "trailhead", "ride_start"] }).notNull(),
  state: text("state").notNull(),
  region: text("region").notNull(),
  lat: real("lat").notNull(),
  lon: real("lon").notNull(),
  elevationBaseFt: integer("elevation_base_ft"),
  elevationSummitFt: integer("elevation_summit_ft"),
  managingAgency: text("managing_agency"),
  officialMapUrl: text("official_map_url"),
  websiteUrl: text("website_url"),
  parkingNotes: text("parking_notes"),
  passOrPermitNotes: text("pass_or_permit_notes"),
  tags: jsonArray("tags"),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  verified: integer("verified", { mode: "boolean" }).notNull().default(false),
});

// ---------- ski_details (1:1 with ski_area locations) ----------
export type TerrainMix = { beginner: number; intermediate: number; advanced: number };

export const skiDetails = sqliteTable("ski_details", {
  locationId: integer("location_id")
    .primaryKey()
    .references(() => locations.id, { onDelete: "cascade" }),
  verticalFt: integer("vertical_ft"),
  trailCount: integer("trail_count"),
  liftCount: integer("lift_count"),
  snowmakingPct: integer("snowmaking_pct"),
  typicalOpenHour: integer("typical_open_hour"),
  typicalCloseHour: integer("typical_close_hour"),
  passAffiliations: jsonArray("pass_affiliations"),
  terrainMix: text("terrain_mix", { mode: "json" }).$type<TerrainMix>(),
});

// ---------- hike_details (many routes per trailhead) ----------
// Owner decision 2026-11-26: a trailhead location can hold several named routes.
export const hikeDetails = sqliteTable("hike_details", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  locationId: integer("location_id")
    .notNull()
    .references(() => locations.id, { onDelete: "cascade" }),
  routeName: text("route_name").notNull(),
  distanceMi: real("distance_mi").notNull(),
  elevationGainFt: integer("elevation_gain_ft").notNull(),
  routeType: text("route_type", { enum: ["loop", "out_and_back", "point_to_point"] }).notNull(),
  difficulty: text("difficulty", { enum: ["easy", "moderate", "hard", "very_hard"] }).notNull(),
  exposure: text("exposure", { enum: ["sheltered", "partial", "above_treeline"] }).notNull(),
  summitElevationFt: integer("summit_elevation_ft"),
  seasonalNotes: text("seasonal_notes"),
  geojsonTrack: text("geojson_track", { mode: "json" }),
});

// ---------- ride_details (many road routes per ride_start) ----------
// Added 2026-11-26 when road cycling moved into launch scope.
export const rideDetails = sqliteTable("ride_details", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  locationId: integer("location_id")
    .notNull()
    .references(() => locations.id, { onDelete: "cascade" }),
  routeName: text("route_name").notNull(),
  distanceMi: real("distance_mi").notNull(),
  elevationGainFt: integer("elevation_gain_ft").notNull(),
  routeType: text("route_type", { enum: ["loop", "out_and_back", "point_to_point"] }).notNull(),
  difficulty: text("difficulty", { enum: ["easy", "moderate", "hard", "very_hard"] }).notNull(),
  surface: text("surface", { enum: ["paved", "mostly_paved"] }).notNull(),
  traffic: text("traffic", { enum: ["low", "moderate", "high"] }).notNull(),
  /** Rough compass direction (0–359) of the first half; used for wind-vs-route until GPX exists. */
  outboundHeadingDeg: integer("outbound_heading_deg").notNull(),
  maxElevationFt: integer("max_elevation_ft"),
  seasonalNotes: text("seasonal_notes"),
  geojsonTrack: text("geojson_track", { mode: "json" }),
});

// ---------- food_stops ----------
export const foodStops = sqliteTable("food_stops", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  lat: real("lat").notNull(),
  lon: real("lon").notNull(),
  nearLocationIds: text("near_location_ids", { mode: "json" }).$type<number[]>().notNull().default(sql`'[]'`),
  kind: text("kind", { enum: ["breakfast", "apres", "brewery", "deli"] }).notNull(),
  notes: text("notes"),
});

// ---------- conditions_cache ----------
export const conditionsCache = sqliteTable("conditions_cache", {
  key: text("key").primaryKey(), // source + lat/lon (2 decimals) + date
  source: text("source").notNull(),
  payloadJson: text("payload_json", { mode: "json" }).notNull(),
  fetchedAt: text("fetched_at").notNull(),
  expiresAt: text("expires_at").notNull(),
});

// ---------- trip_requests ----------
export const tripRequests = sqliteTable("trip_requests", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id),
  rawText: text("raw_text").notNull(),
  parsedJson: text("parsed_json", { mode: "json" }).notNull(),
  createdAt: createdAt(),
});

// ---------- plans ----------
export const plans = sqliteTable("plans", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  userId: integer("user_id").notNull().references(() => users.id),
  tripRequestId: integer("trip_request_id").references(() => tripRequests.id),
  tripDate: text("trip_date").notNull(),
  activity: text("activity", { enum: ["ski", "hike", "ride"] }).notNull(),
  primaryLocationId: integer("primary_location_id").notNull().references(() => locations.id),
  backupLocationId: integer("backup_location_id").references(() => locations.id),
  backupType: text("backup_type", { enum: ["alt_location", "alt_day"] }),
  currentScore: integer("current_score"),
  status: text("status", { enum: ["draft", "saved", "reconsider", "completed", "cancelled"] })
    .notNull()
    .default("draft"),
  timingJson: text("timing_json", { mode: "json" }),
  gearJson: text("gear_json", { mode: "json" }),
  summaryText: text("summary_text"),
  /** The full stored plan (all activities, options, backup, gear) — see src/lib/plan/stored.ts. */
  resultJson: text("result_json", { mode: "json" }),
  createdAt: createdAt(),
  updatedAt: createdAt().$onUpdate(() => new Date().toISOString()),
});

// ---------- plan_score_history ----------
export const planScoreHistory = sqliteTable("plan_score_history", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  planId: integer("plan_id")
    .notNull()
    .references(() => plans.id, { onDelete: "cascade" }),
  scoredAt: text("scored_at").notNull(),
  score: integer("score").notNull(),
  backupScore: integer("backup_score"),
  factorsJson: text("factors_json", { mode: "json" }).notNull(),
  changeNote: text("change_note"),
});

// ---------- events (section 11: anonymous usage events) ----------
export const events = sqliteTable("events", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(), // plan_created, plan_saved, rescore_viewed, backup_swapped
  userId: integer("user_id").references(() => users.id),
  propsJson: text("props_json", { mode: "json" }),
  createdAt: createdAt(),
});
