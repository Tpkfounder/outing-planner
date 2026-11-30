import { describe, expect, it } from "vitest";
import { localTime } from "../src/lib/engine/score/common";
import { computeTiming, hikeDurationMin, rideDurationMin } from "../src/lib/engine/timing";
import { fmtTime } from "../src/lib/format";
import { hikeRoute, makeCandidate, makeDay, makeLocation, makeRequest, rideRoute, WEDNESDAY } from "./fixtures";

describe("time zone helper", () => {
  it("converts New York wall-clock time in winter (EST) and summer (EDT)", () => {
    expect(localTime("2026-12-05", "09:30").toISOString()).toBe("2026-12-05T14:30:00.000Z");
    expect(localTime("2026-07-04", "09:30").toISOString()).toBe("2026-07-04T13:30:00.000Z");
  });
});

describe("ski timing", () => {
  const day = makeDay(WEDNESDAY);
  const c = makeCandidate({ activity: "ski", days: [day], driveMinutes: 90 });

  it("plans first chair + 30 to close − 30, leaving drive + 15 min before", () => {
    const t = computeTiming(c, day, makeRequest());
    expect(fmtTime(t.startActivity)).toBe("9:30 AM");
    expect(fmtTime(t.activityEnd)).toBe("3:30 PM");
    expect(fmtTime(t.leaveBy)).toBe("7:45 AM"); // 9:30 − 90 − 15
    expect(fmtTime(t.homeBy)).toBe("5:15 PM"); // 3:30 + 90 + 15
  });

  it("shortens the day to meet mustBeBackBy and says so", () => {
    const t = computeTiming(c, day, makeRequest({ mustBeBackBy: "15:00" }));
    expect(fmtTime(t.activityEnd)).toBe("1:15 PM"); // 15:00 − 105
    expect(fmtTime(t.homeBy)).toBe("3:00 PM");
    expect(t.warnings.some((w) => /shortened/.test(w))).toBe(true);
    expect(t.infeasible).toBeNull();
  });

  it("is infeasible when less than 2 hours of skiing fit", () => {
    const t = computeTiming(c, day, makeRequest({ mustBeBackBy: "12:00" }));
    expect(t.infeasible).toMatch(/Can't fit/);
  });

  it("respects earliestDeparture", () => {
    const t = computeTiming(c, day, makeRequest({ earliestDeparture: "08:30" }));
    expect(fmtTime(t.leaveBy)).toBe("8:30 AM");
    expect(fmtTime(t.startActivity)).toBe("10:15 AM");
  });
});

describe("hike timing", () => {
  it("Naismith duration with difficulty, kids and winter multipliers", () => {
    const route = hikeRoute({ distanceMi: 5, elevationGainFt: 2000, difficulty: "moderate" });
    expect(hikeDurationMin(route, makeRequest(), false)).toBe(198); // (2 + 1) × 1.1 h
    expect(hikeDurationMin(route, makeRequest({ groupNotes: ["kids"] }), false)).toBe(248); // × 1.25
    expect(hikeDurationMin(route, makeRequest(), true)).toBe(238); // × 1.2
  });

  it("turnaround = sunset − (40% of the hike + 45 min)", () => {
    const day = makeDay("2026-10-07", { all: { summitTempF: 45 }, sunset: "18:30" });
    const c = makeCandidate({ activity: "hike", days: [day], location: makeLocation({ type: "trailhead", ski: null }) });
    const t = computeTiming(c, day, makeRequest());
    // 198 min hike → descent 79 min + 45 = 124 min before 6:30 PM → 4:25:48 PM
    expect(fmtTime(t.turnaroundBy!)).toBe("4:25 PM"); // 4:25:48, shown without seconds
  });
});

describe("ride timing", () => {
  it("ride duration includes climbing and stops", () => {
    // 28 mi / 14 mph = 2 h, 1,500 ft / 1,500 = 1 h → 3 h × (1 + 10/60) = 210 min
    expect(rideDurationMin(rideRoute())).toBe(210);
  });

  it("drives to rides more than 20 minutes away", () => {
    const day = makeDay("2026-10-07", { all: { tempF: 60 }, sunset: "18:30" });
    const c = makeCandidate({ activity: "ride", days: [day], driveMinutes: 45, location: makeLocation({ type: "ride_start", ski: null }) });
    const t = computeTiming(c, day, makeRequest());
    expect(t.fromHome).toBe(false);
    expect(t.driveMinutes).toBe(45);
    expect(fmtTime(t.leaveBy)).toBe("8:00 AM"); // 9:00 − 45 − 15
  });
});
