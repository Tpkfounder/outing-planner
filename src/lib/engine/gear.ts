// Gear engine (spec 6.6): rule-based packing list + logistics. Pure.
import type { DayConditions, HourConditions } from "../conditions/types";
import { avg, hasDog, hasKids, maxOf, minOf, minutesBetween, sumOf, windowHours } from "./score/common";
import type { Candidate, GearItem, HikeRoute, Logistics, ScoredOption, TripRequest } from "./types";

type Ctx = {
  c: Candidate;
  r: TripRequest;
  day: DayConditions;
  hours: HourConditions[];
  option: ScoredOption;
};

type Rule = { when: (x: Ctx) => boolean; items: string[]; reason: string; required?: boolean };

const isHike = (x: Ctx) => x.c.activity === "hike";
const isSki = (x: Ctx) => x.c.activity === "ski";
const isRide = (x: Ctx) => x.c.activity === "ride";
const summitTemp = (x: Ctx) => minOf(x.hours.map((h) => h.summitTempF));
const baseTemp = (x: Ctx) => avg(x.hours.map((h) => h.tempF));
const maxProb = (x: Ctx) => maxOf(x.hours.map((h) => h.precipProbPct));
const aboveTreeline = (x: Ctx) => x.c.route?.kind === "hike" && (x.c.route as HikeRoute).exposure === "above_treeline";
const minutesBeforeSunset = (x: Ctx, iso: string | undefined) => (iso ? minutesBetween(new Date(iso), new Date(x.option.timing.sunset)) : Infinity);

export const GEAR_RULES: Rule[] = [
  // Hiking
  { when: isHike, items: ["Water", "Snacks", "Map and phone with a charged battery", "Headlamp", "First aid kit", "Layers"], reason: "Hiking base kit" },
  { when: (x) => isHike(x) && summitTemp(x) < 32, items: ["Insulated layer", "Hat", "Gloves", "Hand warmers"], reason: "Below freezing at the summit" },
  {
    when: (x) => isHike(x) && x.option.result.factors.some((f) => f.key === "surface" && /ice|snow/i.test(f.reason)),
    items: ["Microspikes", "Gaiters"],
    reason: "Snow or ice likely on the trail",
  },
  {
    when: (x) => isHike(x) && aboveTreeline(x) && maxOf(x.hours.map((h) => h.summitWindMph)) > 25,
    items: ["Shell jacket", "Goggles", "Face covering"],
    reason: "Windy above treeline",
  },
  {
    // Spec 6.6 says "turnaround within 90 min of sunset". turnaroundBy is the LATEST safe
    // turnaround (always ≥ 45 min before sunset), so we check the planned finish instead.
    when: (x) => isHike(x) && minutesBeforeSunset(x, x.option.timing.activityEnd) < 90,
    items: ["Headlamp (required)"],
    reason: "Finishing within 90 minutes of sunset",
    required: true,
  },
  // Any activity
  { when: (x) => maxProb(x) > 40 && !isRide(x), items: ["Rain shell", "Pack cover", "Dry change of clothes in the car"], reason: "Rain likely" },
  { when: (x) => hasKids(x.r), items: ["Extra snacks", "Extra layers for the kids"], reason: "Kids in the group" },
  { when: (x) => hasDog(x.r) && !isSki(x), items: ["Dog water and bowl", "Leash"], reason: "Dog in the group" },
  // Skiing
  { when: isSki, items: ["Helmet", "Goggles", "Lift ticket or pass"], reason: "Skiing base kit" },
  { when: (x) => isSki(x) && baseTemp(x) < 15, items: ["Face mask", "Hand and toe warmers"], reason: "Below 15°F" },
  { when: (x) => isSki(x) && baseTemp(x) > 40, items: ["Lighter layers", "Sunscreen"], reason: "Spring conditions" },
  // Road cycling
  { when: isRide, items: ["Helmet", "Water bottles", "Spare tube", "Pump or CO2", "Tire levers", "Phone, ID and cash"], reason: "Road cycling base kit" },
  { when: (x) => isRide(x) && baseTemp(x) < 45, items: ["Thermal gloves", "Shoe covers", "Wind jacket", "Base layer"], reason: "Below 45°F" },
  { when: (x) => isRide(x) && maxProb(x) > 30, items: ["Rain jacket", "Fenders if you have them"], reason: "Rain possible" },
  {
    when: (x) => isRide(x) && (minutesBeforeSunset(x, x.option.timing.activityEnd) < 60 || avg(x.hours.map((h) => h.cloudPct)) > 85),
    items: ["Front and rear lights (required)"],
    reason: "Finishing near sunset or under heavy overcast",
    required: true,
  },
  { when: (x) => isRide(x) && maxOf(x.hours.map((h) => h.tempF)) > 80, items: ["Extra bottle", "Electrolytes", "Sunscreen"], reason: "Hot ride" },
];

export function buildGear(option: ScoredOption, r: TripRequest): GearItem[] {
  const c = option.candidate;
  const day = c.days.find((d) => d.date === option.date);
  if (!day) return [];
  const hours = windowHours(day.hours, new Date(option.timing.startActivity), new Date(option.timing.activityEnd));
  const ctx: Ctx = { c, r, day, hours, option };
  const out: GearItem[] = [];
  const seen = new Set<string>();
  for (const rule of GEAR_RULES) {
    if (!rule.when(ctx)) continue;
    for (const item of rule.items) {
      const k = item.replace(" (required)", "").toLowerCase();
      const existing = out.find((g) => g.item.replace(" (required)", "").toLowerCase() === k);
      if (existing) {
        if (rule.required) Object.assign(existing, { item, required: true, reason: rule.reason });
        continue;
      }
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ item, required: rule.required ?? false, reason: rule.reason });
    }
  }
  // Snowfall on the drive (not covered by the activity window)
  if (sumOf(day.hours.map((h) => h.snowIn)) >= 2) out.push({ item: "Snow brush and scraper; allow extra drive time", required: false, reason: "Snow on the roads" });
  return out;
}

const MWOBS = { label: "Mount Washington Observatory higher-summits forecast", url: "https://www.mountwashington.org/experience-the-weather/higher-summit-forecast.aspx" };
const MWAC = { label: "Mount Washington Avalanche Center", url: "https://www.mountwashingtonavalanchecenter.org/" };

export const HIKE_FOOTER = "Conditions change fast in the mountains. Check official forecasts and turn back if conditions worsen.";
export const RIDE_FOOTER = "Road conditions and traffic change. Ride to conditions, and check for closures before you go.";

export function buildLogistics(option: ScoredOption): Logistics {
  const c = option.candidate;
  const links: Logistics["safetyLinks"] = [];
  if (c.activity === "hike" && c.location.region === "White Mountains" && aboveTreeline({ c } as Ctx)) {
    links.push(MWOBS);
    const m = Number(option.date.slice(5, 7));
    if (m >= 11 || m <= 5) links.push(MWAC);
  }
  return {
    parking: c.location.parkingNotes,
    passes: c.location.passOrPermitNotes,
    foodStops: c.foodStops,
    officialMapUrl: c.location.officialMapUrl,
    websiteUrl: c.location.websiteUrl,
    safetyLinks: links,
    footer: c.activity === "hike" ? HIKE_FOOTER : c.activity === "ride" ? RIDE_FOOTER : null,
  };
}
