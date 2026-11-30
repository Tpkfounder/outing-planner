import { describe, expect, it } from "vitest";
import { chooseBackup } from "../src/lib/engine/backup";
import { plan, resolveDates, scoreOption } from "../src/lib/engine/planner";
import { makeCandidate, makeDay, makeLocation, makeRequest, WEDNESDAY } from "./fixtures";

const good = makeDay(WEDNESDAY, { all: { tempF: 24 }, summary: { snowLast72hIn: 8 } });
const bad = makeDay(WEDNESDAY, { all: { tempF: 40, rainIn: 0.05, precipIn: 0.05 } });

describe("resolveDates", () => {
  const avail = ["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14", "2026-12-15"];
  it("weekend → Saturday and Sunday", () => {
    expect(resolveDates(makeRequest({ date: "2026-12-10", dateFlex: "weekend" }), "2026-12-09", avail)).toEqual(["2026-12-12", "2026-12-13"]);
  });
  it("exact → that date", () => {
    expect(resolveDates(makeRequest({ date: "2026-12-11" }), "2026-12-09", avail)).toEqual(["2026-12-11"]);
  });
  it("no date → today", () => {
    expect(resolveDates(makeRequest({ date: null }), "2026-12-09", avail)).toEqual(["2026-12-09"]);
  });
});

describe("backup engine", () => {
  const r = makeRequest();
  const a = makeCandidate({ activity: "ski", days: [good], location: makeLocation({ id: 1, name: "A", region: "Catskills", lat: 42.2, lon: -74.2 }) });
  const near = makeCandidate({ activity: "ski", days: [good], location: makeLocation({ id: 2, name: "Near", region: "Catskills", lat: 42.25, lon: -74.25 }) });
  const far = makeCandidate({ activity: "ski", days: [good], location: makeLocation({ id: 3, name: "Far", region: "Southern Vermont", lat: 43.1, lon: -72.9 }) });

  it("prefers a different weather zone on the same day", () => {
    const ranked = [a, near, far].map((c) => scoreOption(c, WEDNESDAY, r)!);
    const b = chooseBackup(ranked[0], ranked);
    expect(b.type).toBe("alt_location");
    if (b.type === "alt_location") expect(b.option.candidate.location.name).toBe("Far");
  });

  it("says so plainly when nothing scores ≥ 50", () => {
    const poor = makeCandidate({ activity: "ski", days: [bad], location: makeLocation({ id: 4, name: "Poor" }) });
    const ranked = [a, poor].map((c) => scoreOption(c, WEDNESDAY, r)!);
    expect(chooseBackup(ranked[0], ranked)).toEqual({ type: "none", reason: "No good backup in this window. Consider postponing." });
  });
});

describe("planner", () => {
  it("returns the best of each requested activity and a verdict", () => {
    const ski = makeCandidate({ activity: "ski", days: [good] });
    const hike = makeCandidate({ activity: "hike", days: [bad], location: makeLocation({ id: 9, type: "trailhead", ski: null }) });
    const res = plan(makeRequest({ activities: ["ski", "hike"] }), [ski, hike], WEDNESDAY);
    expect(res.byActivity.map((p) => p.activity)).toEqual(["ski", "hike"]);
    expect(res.winner).toBe("ski");
    expect(res.verdict).toMatch(/^Skiing wins Wednesday/);
    expect(res.byActivity[0].gear.length).toBeGreaterThan(0);
  });
});
