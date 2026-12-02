// Engine types (spec section 6). The engine is pure: data in → result out, no API calls.
import { z } from "zod";
import type { DayConditions } from "../conditions/types";
import type { ActivityKey } from "../activities";

// ---------- TripRequest (spec section 5; the LLM parser's output) ----------

export const tripRequestSchema = z.object({
  activities: z.array(z.enum(["ski", "hike", "ride"])).min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  dateFlex: z.enum(["exact", "weekend", "any_day_this_week"]),
  start: z.object({ label: z.string(), lat: z.number().optional(), lon: z.number().optional() }).nullable(),
  maxDriveMinutes: z.number().int().positive().nullable(),
  mustBeBackBy: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
  earliestDeparture: z.string().regex(/^\d{2}:\d{2}$/).nullable(),
  difficulty: z.enum(["easy", "moderate", "hard", "any"]),
  groupNotes: z.array(z.string()),
  passes: z.array(z.string()),
  preferences: z.array(z.string()),
  missingFields: z.array(z.string()),
  /** Places the user named or picked (catalog slugs). When set, only these are planned. */
  places: z.array(z.string()).default([]),
});
export type TripRequest = z.infer<typeof tripRequestSchema>;

// ---------- Locations as the engine sees them ----------

export type Difficulty = "easy" | "moderate" | "hard" | "very_hard";

export type EngineLocation = {
  id: number;
  slug: string;
  name: string;
  type: "ski_area" | "trailhead" | "ride_start";
  state: string;
  region: string;
  lat: number;
  lon: number;
  elevationBaseFt: number;
  elevationSummitFt: number | null;
  tags: string[];
  isActive: boolean;
  parkingNotes: string | null;
  passOrPermitNotes: string | null;
  officialMapUrl: string | null;
  websiteUrl: string | null;
  ski: {
    verticalFt: number | null;
    typicalOpenHour: number;
    typicalCloseHour: number;
    passAffiliations: string[];
  } | null;
};

/** Seasonal closure on a route (dates MM-DD, may wrap the new year). */
export type Closure = { from: string; to: string; what: string; effect: "closed" | "extra_miles"; extraMiles?: number };

export type HikeRoute = {
  kind: "hike";
  id: number;
  routeName: string;
  distanceMi: number;
  elevationGainFt: number;
  routeType: "loop" | "out_and_back" | "point_to_point";
  difficulty: Difficulty;
  exposure: "sheltered" | "partial" | "above_treeline";
  summitElevationFt: number | null;
  seasonalNotes: string | null;
  closures?: Closure[];
};

export type RideRoute = {
  kind: "ride";
  id: number;
  routeName: string;
  distanceMi: number;
  elevationGainFt: number;
  routeType: "loop" | "out_and_back" | "point_to_point";
  difficulty: Difficulty;
  surface: "paved" | "mostly_paved";
  traffic: "low" | "moderate" | "high";
  outboundHeadingDeg: number;
  maxElevationFt: number | null;
  seasonalNotes: string | null;
  closures?: Closure[];
};

export type Route = HikeRoute | RideRoute;

export type FoodStop = { name: string; kind: string; notes: string | null; lat: number; lon: number };

/** One thing the user could do: a ski area, or a specific hike/ride route at a location. */
export type Candidate = {
  activity: ActivityKey;
  location: EngineLocation;
  route: Route | null;
  /** Drive from the start point, minutes (0 for rides from home). */
  driveMinutes: number;
  driveMethod: "ors" | "estimate";
  /** The 7 normalized days for this location (all candidate dates come from here). */
  days: DayConditions[];
  foodStops: FoodStop[];
  /** When the forecast was fetched, for "Forecast updated …". */
  forecastFetchedAt: string;
};

// ---------- Engine outputs ----------

export type Factor = { key: string; name: string; score: number; weight: number; reason: string };

export type Label = "GREAT" | "GOOD" | "MARGINAL" | "POOR" | "NO-GO";

export type ScoreResult = {
  score: number;
  label: Label;
  factors: Factor[];
  /** Weighted average of factors before penalties. */
  weightedTotal: number;
  penalties: { reason: string; points: number }[];
  hardStops: string[];
  warnings: string[];
};

export type Timing = {
  leaveBy: string;
  arrive: string;
  startActivity: string;
  turnaroundBy?: string;
  activityEnd: string;
  homeBy: string;
  driveMinutes: number;
  /** Planned activity time in hours (after any shortening). */
  activityHours: number;
  sunrise: string;
  sunset: string;
  warnings: string[];
  /** Set when the activity can't fit the day at all (becomes a hard stop). */
  infeasible: string | null;
  /** True when a ride starts from home with no drive. */
  fromHome?: boolean;
};

export type GearItem = { item: string; required: boolean; reason: string };

export type Logistics = {
  parking: string | null;
  passes: string | null;
  foodStops: FoodStop[];
  officialMapUrl: string | null;
  websiteUrl: string | null;
  safetyLinks: { label: string; url: string }[];
  footer: string | null;
};

export type ScoredOption = {
  candidate: Candidate;
  date: string;
  timing: Timing;
  result: ScoreResult;
};

export type Backup =
  | { type: "alt_location"; option: ScoredOption; reason: string }
  | { type: "alt_day"; option: ScoredOption; reason: string }
  | { type: "none"; reason: string };

export type ActivityPlan = {
  activity: ActivityKey;
  best: ScoredOption | null;
  backup: Backup;
  /** Top 5, best first (includes `best`). */
  options: ScoredOption[];
  gear: GearItem[];
  logistics: Logistics | null;
};

export type PlanResult = {
  request: TripRequest;
  dates: string[];
  byActivity: ActivityPlan[];
  /** Best activity overall, and the one-line comparison verdict (spec 6.7). */
  winner: ActivityKey | null;
  verdict: string | null;
};
