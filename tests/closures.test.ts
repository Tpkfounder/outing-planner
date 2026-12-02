import { describe, expect, it } from "vitest";
import { activeClosures } from "../src/lib/engine/score/common";
import { scoreOption } from "../src/lib/engine/planner";
import type { Closure } from "../src/lib/engine/types";
import { hikeRoute, makeCandidate, makeDay, makeLocation, makeRequest, rideRoute } from "./fixtures";

const bearNotch: Closure = { from: "11-15", to: "05-15", what: "Bear Notch Road", effect: "closed" };
const zealandRd: Closure = { from: "11-15", to: "05-15", what: "Zealand Road gate", effect: "extra_miles", extraMiles: 5 };

const mild = { tempF: 60, windMph: 5, gustMph: 8, cloudPct: 10, summitTempF: 50, summitWindChillF: 48 };

describe("seasonal closures (owner request 2026-12-02)", () => {
  it("a closed road makes the ride a no-go in season, with the reason first", () => {
    const day = makeDay("2026-12-09", { all: mild });
    const c = makeCandidate({ activity: "ride", days: [day], route: rideRoute({ closures: [bearNotch] }), location: makeLocation({ type: "ride_start", ski: null }) });
    const o = scoreOption(c, day.date, makeRequest())!;
    expect(o.result.label).toBe("NO-GO");
    expect(o.result.hardStops[0]).toMatch(/^Closed for the season: Bear Notch Road \(about Nov 15–May 15/);
  });

  it("the same ride is fine outside the closure window", () => {
    const day = makeDay("2026-07-15", { all: { ...mild, tempF: 70 }, sunset: "20:25" });
    const c = makeCandidate({ activity: "ride", days: [day], route: rideRoute({ closures: [bearNotch] }), location: makeLocation({ type: "ride_start", ski: null }) });
    const o = scoreOption(c, day.date, makeRequest())!;
    expect(o.result.hardStops).toEqual([]);
    expect(activeClosures(c, day.date)).toEqual([]);
  });

  it("windows that wrap the new year apply in January too", () => {
    const c = makeCandidate({ activity: "ride", days: [], route: rideRoute({ closures: [bearNotch] }) });
    expect(activeClosures(c, "2027-01-20")).toHaveLength(1);
    expect(activeClosures(c, "2027-06-01")).toHaveLength(0);
  });

  it("a gated road adds miles: longer hike, a warning, and no hard stop", () => {
    const day = makeDay("2026-12-09", { all: mild, sunset: "16:20" });
    const loc = makeLocation({ type: "trailhead", ski: null });
    const open = makeCandidate({ activity: "hike", days: [day], route: hikeRoute({ distanceMi: 4.4, elevationGainFt: 2300 }), location: loc });
    const gated = makeCandidate({ activity: "hike", days: [day], route: hikeRoute({ distanceMi: 4.4, elevationGainFt: 2300, closures: [zealandRd] }), location: loc });
    const a = scoreOption(open, day.date, makeRequest())!;
    const b = scoreOption(gated, day.date, makeRequest())!;
    expect(b.timing.activityHours).toBeGreaterThan(a.timing.activityHours);
    expect(b.timing.warnings.some((w) => /Adds about 5 miles round trip: Zealand Road gate/.test(w))).toBe(true);
    expect(b.result.hardStops.some((h) => /Closed for the season/.test(h))).toBe(false);
  });
});
