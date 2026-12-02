// Rule-based request parser. Used when no LLM is configured, or when the LLM fails twice.
// Handles the common phrasings; anything it can't read goes into missingFields.
import { activityForType } from "../activities";
import { placesInText } from "../data/placeSearch";
import type { TripRequest } from "../engine/types";

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

const addDays = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const dow = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

/** "5" → "17:00" (afternoon assumed for return times), "5:30pm" → "17:30", "17:00" → "17:00". */
function toHHMM(h: string, m: string | undefined, ampm: string | undefined, assumePmBelow: number): string {
  let hour = Number(h);
  const min = Number(m ?? 0);
  if (ampm?.toLowerCase().startsWith("p") && hour < 12) hour += 12;
  if (ampm?.toLowerCase().startsWith("a") && hour === 12) hour = 0;
  if (!ampm && hour < assumePmBelow) hour += 12;
  return `${String(hour).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
}

export function parseWithRules(text: string, today: string): TripRequest {
  const t = text.toLowerCase();
  const missing: string[] = [];

  // Places named in the text ("Mount Washington", "hunter mtn")
  const places = placesInText(text);

  // Activities
  const activities: TripRequest["activities"] = [];
  if (/\bski(ing|er)?\b|snowboard/.test(t)) activities.push("ski");
  if (/\bhik(e|ing|er)\b|summit|trail|climb a|peak/.test(t)) activities.push("hike");
  if (/\b(road )?ride\b|cycl|\bbik(e|ing)\b|road bike/.test(t)) activities.push("ride");
  if (activities.length === 0 && places.length > 0) {
    for (const p of places) {
      const k = activityForType(p.type).key;
      if (!activities.includes(k)) activities.push(k);
    }
  }
  if (activities.length === 0) activities.push("ski", "hike", "ride");

  // Date
  let date: string | null = null;
  let dateFlex: TripRequest["dateFlex"] = "exact";
  const iso = t.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (iso) date = iso[1];
  else if (/\btoday\b/.test(t)) date = today;
  else if (/\btomorrow\b/.test(t)) date = addDays(today, 1);
  else if (/\b(this|the) weekend\b|\bweekend\b/.test(t)) {
    date = addDays(today, (6 - dow(today) + 7) % 7);
    if (dow(today) === 0) date = today;
    dateFlex = "weekend";
  } else if (/\bthis week\b|any day/.test(t)) {
    date = today;
    dateFlex = "any_day_this_week";
  } else {
    const named = DAYS.findIndex((d) => new RegExp(`\\b${d}\\b`).test(t));
    if (named >= 0) {
      const next = /\bnext\b/.test(t) ? 7 : 0;
      date = addDays(today, ((named - dow(today) + 7) % 7) + next);
    }
  }
  if (!date) missing.push("date");

  // Drive limit: "2.5 hours", "90 min", "2 hr drive"
  let maxDriveMinutes: number | null = null;
  const hrs = t.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/);
  const mins = t.match(/(\d+)\s*(?:minutes?|mins?)\b/);
  if (hrs) maxDriveMinutes = Math.round(Number(hrs[1]) * 60);
  else if (mins) maxDriveMinutes = Number(mins[1]);

  // Return deadline: "back by 5", "home by 5:30pm", "by 17:00"
  let mustBeBackBy: string | null = null;
  const back = t.match(/(?:back|home|return(?:ed)?)\s*(?:by|before)\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)?/);
  if (back) mustBeBackBy = toHHMM(back[1], back[2], back[3], 12);

  // Earliest departure: "leave at 6", "leave after 7am"
  let earliestDeparture: string | null = null;
  const leave = t.match(/(?:leave|leaving|depart|start)\s*(?:at|after|around)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  if (leave) earliestDeparture = toHHMM(leave[1], leave[2], leave[3], 0);

  // Difficulty
  let difficulty: TripRequest["difficulty"] = "any";
  if (/\b(big|hard|challeng|tough|strenuous|long)\b/.test(t)) difficulty = "hard";
  else if (/\b(moderate|medium)\b/.test(t)) difficulty = "moderate";
  else if (/\b(easy|short|gentle|stroll|mellow)\b/.test(t)) difficulty = "easy";

  const groupNotes: string[] = [];
  if (/\bkids?\b|child|children|family|son|daughter/.test(t)) groupNotes.push("with kids");
  if (/\bdogs?\b|\bpup/.test(t)) groupNotes.push("with dog");
  if (/beginner/.test(t)) groupNotes.push("beginner");

  const passes = ["Ikon", "Epic", "Indy"].filter((p) => t.includes(p.toLowerCase()));
  const preferences: string[] = [];
  if (/fire ?tower/.test(t)) preferences.push("fire tower");
  if (/\bviews?\b|vista|scenic/.test(t)) preferences.push("views");
  if (/crowd|quiet/.test(t)) preferences.push("avoid crowds");

  return {
    activities,
    date,
    dateFlex,
    start: null,
    maxDriveMinutes,
    mustBeBackBy,
    earliestDeparture,
    difficulty,
    groupNotes,
    passes,
    preferences,
    missingFields: missing,
    places: places.map((p) => p.slug),
  };
}
