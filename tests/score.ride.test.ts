import { describe, expect, it } from "vitest";
import { scoreRide, windComponents } from "../src/lib/engine/score/ride";
import { computeTiming } from "../src/lib/engine/timing";
import { buildGear } from "../src/lib/engine/gear";
import type { RideRoute } from "../src/lib/engine/types";
import { fmtTime } from "../src/lib/format";
import { makeCandidate, makeDay, makeLocation, makeRequest, rideRoute } from "./fixtures";

const OCT = "2026-10-14"; // Wednesday
const mild = { tempF: 62, windMph: 6, gustMph: 10, cloudPct: 15 };

function run(day: ReturnType<typeof makeDay>, route: Partial<RideRoute> = {}, drive = 10, prev: ReturnType<typeof makeDay> | null = null) {
  const c = makeCandidate({ activity: "ride", days: [day], route: rideRoute(route), driveMinutes: drive, location: makeLocation({ type: "ride_start", ski: null, elevationBaseFt: 300 }) });
  const r = makeRequest();
  const timing = computeTiming(c, day, r);
  return { c, r, timing, result: scoreRide(c, day, prev, timing, r) };
}

describe("ride score", () => {
  it("a mild, calm, dry weekday ride from home scores well", () => {
    const { timing, result } = run(makeDay(OCT, { all: mild, sunset: "18:15" }));
    expect(timing.fromHome).toBe(true);
    expect(timing.driveMinutes).toBe(0);
    expect(result.hardStops).toEqual([]);
    expect(result.score).toBeGreaterThanOrEqual(80);
  });

  it("frosty morning: start waits for roads above 35°F", () => {
    const day = makeDay(OCT, { hour: (h) => ({ ...mild, tempF: h < 11 ? 30 : 45 }), sunset: "18:15" });
    const { timing } = run(day);
    expect(fmtTime(timing.startActivity)).toBe("11:00 AM");
    expect(timing.warnings.some((w) => /Start pushed/.test(w))).toBe(true);
  });

  it("below freezing after recent precipitation is a black-ice NO-GO", () => {
    const prev = makeDay("2026-10-13", { hour: (h) => (h >= 18 ? { precipIn: 0.1, rainIn: 0.1, tempF: 33 } : { tempF: 40 }) });
    const day = makeDay(OCT, { hour: (h) => ({ ...mild, tempF: h < 9 ? 29 : 40 }), sunset: "18:15" });
    const { result } = run(day, { outboundHeadingDeg: 0 }, 10, prev);
    expect(result.hardStops.some((h) => /Black ice/.test(h))).toBe(true);
    expect(result.label).toBe("NO-GO");
  });

  it("headwind on the way home scores lower than tailwind home", () => {
    // Route heads north first. Wind FROM the south → tailwind out, headwind home.
    const southWind = makeDay(OCT, { all: { ...mild, windMph: 14, windDirDeg: 180 }, sunset: "18:15" });
    const northWind = makeDay(OCT, { all: { ...mild, windMph: 14, windDirDeg: 0 }, sunset: "18:15" });
    const headHome = run(southWind).result.factors.find((f) => f.key === "wind")!;
    const tailHome = run(northWind).result.factors.find((f) => f.key === "wind")!;
    expect(headHome.reason).toMatch(/headwind on the way home/);
    expect(tailHome.reason).toMatch(/tailwind on the way home/);
    expect(headHome.score).toBeLessThan(tailHome.score);
  });

  it("wind components follow compass math", () => {
    const c = windComponents(10, 0, 0); // wind from the north, riding north
    expect(c.outbound).toBeCloseTo(10);
    expect(c.home).toBeCloseTo(-10);
    expect(windComponents(10, 90, 0).outbound).toBeCloseTo(0);
  });

  it("high summit road out of season is a hard stop", () => {
    const { result } = run(makeDay("2026-12-02", { all: { ...mild, tempF: 40 } }), { maxElevationFt: 4600 });
    expect(result.hardStops).toContain("Summit road likely closed for the season");
  });

  it("cold ride gear includes thermal gloves and shoe covers", () => {
    const day = makeDay(OCT, { all: { ...mild, tempF: 40 }, sunset: "18:15" });
    const x = run(day);
    const items = buildGear({ candidate: x.c, date: OCT, timing: x.timing, result: x.result }, x.r).map((g) => g.item);
    expect(items).toEqual(expect.arrayContaining(["Thermal gloves", "Shoe covers", "Helmet"]));
  });
});
