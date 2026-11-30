import { describe, expect, it } from "vitest";
import { scoreHike } from "../src/lib/engine/score/hike";
import { computeTiming } from "../src/lib/engine/timing";
import { buildGear } from "../src/lib/engine/gear";
import type { HikeRoute, TripRequest } from "../src/lib/engine/types";
import { hikeRoute, makeCandidate, makeDay, makeLocation, makeRequest, WEDNESDAY } from "./fixtures";

function run(day: ReturnType<typeof makeDay>, route: Partial<HikeRoute> = {}, req: Partial<TripRequest> = {}, loc = {}) {
  const c = makeCandidate({ activity: "hike", days: [day], route: hikeRoute(route), location: makeLocation({ type: "trailhead", ski: null, ...loc }) });
  const r = makeRequest(req);
  const timing = computeTiming(c, day, r);
  const result = scoreHike(c, day, timing, r);
  return { c, r, timing, result, option: { candidate: c, date: day.date, timing, result } };
}

const nice = { tempF: 55, summitTempF: 48, summitWindChillF: 46, summitWindMph: 8, summitGustMph: 12, cloudPct: 10 };

describe("hike score", () => {
  it("a calm, clear, mild day on a sheltered trail is GREAT", () => {
    const { result } = run(makeDay("2026-10-07", { all: nice, sunset: "18:30" }));
    expect(result.hardStops).toEqual([]);
    expect(result.score).toBeGreaterThanOrEqual(80);
  });

  it("windy summit day above treeline: wind chill below −10°F is NO-GO", () => {
    const day = makeDay(WEDNESDAY, { all: { summitTempF: 5, summitWindMph: 50, summitGustMph: 65, summitWindChillF: -22 } });
    const { result } = run(day, { exposure: "above_treeline", summitElevationFt: 5249 }, {}, { region: "White Mountains", state: "NH" });
    expect(result.hardStops.some((h) => /Wind chill/.test(h))).toBe(true);
    expect(result.label).toBe("NO-GO");
    // Above treeline doubles the summit-wind weight.
    expect(result.factors.find((f) => f.key === "summitWind")?.weight).toBe(30);
  });

  it("short-daylight December: a 15-mile, 3,200 ft route doesn't fit (NO-GO)", () => {
    const day = makeDay("2026-12-21", { sunrise: "07:25", sunset: "16:20" });
    const { timing, result } = run(day, { distanceMi: 14.8, elevationGainFt: 3170, difficulty: "very_hard", exposure: "above_treeline" });
    expect(timing.infeasible).toMatch(/daylight/i);
    expect(result.label).toBe("NO-GO");
  });

  it("family hike: slower pace, kid gear, and a penalty on very hard routes", () => {
    const day = makeDay("2026-10-07", { all: nice, sunset: "18:30" });
    const adults = run(day, {}, {});
    const kids = run(day, {}, { groupNotes: ["with my kids"] });
    expect(kids.timing.activityHours).toBeGreaterThan(adults.timing.activityHours);
    expect(buildGear(kids.option, kids.r).map((g) => g.item)).toContain("Extra layers for the kids");
    const hard = run(day, { difficulty: "very_hard" }, { groupNotes: ["with my kids"] });
    expect(hard.result.penalties.some((p) => /kids/.test(p.reason))).toBe(true);
  });

  it("thunderstorms on an exposed route are a hard stop", () => {
    const day = makeDay("2026-07-15", { all: { ...nice, tempF: 80 }, hour: (h) => (h === 10 ? { weatherCode: 95, precipProbPct: 70 } : {}), sunset: "20:25" });
    const { result } = run(day, { exposure: "partial" });
    expect(result.hardStops).toContain("Thunderstorms forecast on an exposed route");
  });

  it("mud season on a high Vermont trail gets a warning and a surface penalty", () => {
    const day = makeDay("2026-04-20", { all: { ...nice, summitTempF: 40 }, sunset: "19:40" });
    const { result } = run(day, { summitElevationFt: 4083 }, {}, { state: "VT", region: "Green Mountains" });
    expect(result.warnings.some((w) => /Mud season/.test(w))).toBe(true);
    expect(result.factors.find((f) => f.key === "surface")?.score).toBeLessThanOrEqual(40);
  });

  it("wanting views gives sky more weight", () => {
    const day = makeDay("2026-10-07", { all: nice, sunset: "18:30" });
    const plain = run(day).result.factors.find((f) => f.key === "sky")!.weight;
    const views = run(day, {}, { preferences: ["views"] }).result.factors.find((f) => f.key === "sky")!.weight;
    expect(views).toBeGreaterThan(plain);
  });
});
