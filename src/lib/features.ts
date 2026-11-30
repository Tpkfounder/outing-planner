// Feature checks for a future paid tier (spec section 11). Every gated feature goes through can().
// During the beta everything is allowed; flip BETA_ALL_FEATURES off to enforce the free limits.

export type Feature = "save_trip" | "daily_rescore" | "smart_alerts" | "calendar" | "multi_day";
type Tier = "free" | "pro";

const BETA_ALL_FEATURES = true;

/** Free-tier limits (spec 11: "1 saved trip"). */
export const FREE_LIMITS = { savedTrips: 1 } as const;

const PRO_ONLY: Feature[] = ["daily_rescore", "smart_alerts", "calendar", "multi_day"];

export function can(user: { planTier: Tier }, feature: Feature, usage: { savedTrips?: number } = {}): boolean {
  if (BETA_ALL_FEATURES || user.planTier === "pro") return true;
  if (feature === "save_trip") return (usage.savedTrips ?? 0) < FREE_LIMITS.savedTrips;
  return !PRO_ONLY.includes(feature);
}
