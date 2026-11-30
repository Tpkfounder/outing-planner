// The activities the user switches between (spec section 1: ski, hike, road cycling).
// No database imports here: client components use this file.

export type LocationType = "ski_area" | "trailhead" | "ride_start";
export type ActivityKey = "ski" | "hike" | "ride";

export const ACTIVITIES: readonly { key: ActivityKey; label: string; type: LocationType; color: string }[] = [
  { key: "ski", label: "Ski", type: "ski_area", color: "#2563eb" },
  { key: "hike", label: "Hike", type: "trailhead", color: "#16a34a" },
  { key: "ride", label: "Road cycling", type: "ride_start", color: "#ea580c" },
];

export const activityForType = (type: LocationType) =>
  ACTIVITIES.find((a) => a.type === type) ?? ACTIVITIES[0];
