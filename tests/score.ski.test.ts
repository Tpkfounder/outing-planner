import { describe, expect, it } from "vitest";
import { scoreSki } from "../src/lib/engine/score/ski";
import { computeTiming } from "../src/lib/engine/timing";
import { makeCandidate, makeDay, makeRequest, SATURDAY, WEDNESDAY } from "./fixtures";

function score(day: ReturnType<typeof makeDay>, over: Parameters<typeof makeCandidate>[0] | object = {}, prev: ReturnType<typeof makeDay> | null = null) {
  const c = makeCandidate({ activity: "ski", days: [day], ...over });
  const r = makeRequest();
  return scoreSki(c, day, prev, computeTiming(c, day, r), r);
}

describe("ski score", () => {
  it("powder day scores GREAT", () => {
    const day = makeDay(WEDNESDAY, { all: { tempF: 24, summitGustMph: 15, summitWindMph: 10, summitWindChillF: 10 }, summary: { snowLast72hIn: 10 } });
    const res = score(day);
    expect(res.hardStops).toEqual([]);
    expect(res.score).toBeGreaterThanOrEqual(80);
    expect(res.label).toBe("GREAT");
    expect(res.factors.find((f) => f.key === "newSnow72h")?.score).toBe(100);
  });

  it("rain day scores poorly", () => {
    const day = makeDay(WEDNESDAY, {
      all: { tempF: 39, summitWindChillF: 30 },
      hour: (h) => (h >= 9 && h <= 15 ? { rainIn: 0.08, precipIn: 0.08, precipProbPct: 90 } : {}),
      summary: { hoursSinceRain: 2 },
    });
    const res = score(day);
    expect(res.score).toBeLessThan(65);
    expect(res.factors.find((f) => f.key === "rain")?.score).toBeLessThanOrEqual(30);
  });

  it("freezing rain during operating hours is NO-GO", () => {
    const day = makeDay(WEDNESDAY, { hour: (h) => (h === 11 ? { rainIn: 0.05, precipIn: 0.05, tempF: 31 } : {}), summary: { snowLast72hIn: 8 } });
    const res = score(day);
    expect(res.hardStops[0]).toMatch(/Freezing rain/);
    expect(res.score).toBeLessThanOrEqual(25);
    expect(res.label).toBe("NO-GO");
  });

  it("sustained summit wind over 50 mph is NO-GO", () => {
    const day = makeDay(WEDNESDAY, { all: { summitWindMph: 55, summitGustMph: 70 } });
    const res = score(day);
    expect(res.hardStops.some((h) => /Sustained summit wind/.test(h))).toBe(true);
    expect(res.label).toBe("NO-GO");
  });

  it("out of season is NO-GO", () => {
    const res = score(makeDay("2026-07-15", { all: { tempF: 75 } }));
    expect(res.hardStops).toContain("Likely closed for the season");
  });

  it("Saturday crowds cost points vs a weekday", () => {
    const wed = score(makeDay(WEDNESDAY));
    const sat = score(makeDay(SATURDAY));
    expect(sat.score).toBeLessThan(wed.score);
  });

  it("freeze–thaw after a warm day caps base quality", () => {
    const prev = makeDay("2026-12-08", { all: { tempF: 45 } });
    const day = makeDay(WEDNESDAY, { all: { tempF: 22 } });
    const res = score(day, {}, prev);
    expect(res.factors.find((f) => f.key === "baseQuality")?.score).toBeLessThanOrEqual(50);
  });

  it("always returns the full factor list including the open-terrain placeholder", () => {
    const res = score(makeDay(WEDNESDAY));
    expect(res.factors.map((f) => f.key).sort()).toEqual(
      ["baseQuality", "crowds", "mountainSize", "newSnow72h", "openTerrain", "rain", "snowDuringDay", "temperature", "wind"].sort(),
    );
    expect(res.factors.find((f) => f.key === "openTerrain")?.weight).toBe(0);
  });
});
