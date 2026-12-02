import { describe, expect, it } from "vitest";
import { normalize, placesInText, suggestPlaces } from "../src/lib/data/placeSearch";
import { parseWithRules } from "../src/lib/llm/rulesParser";
import { createPlan } from "../src/lib/plan/create";
import { getPlan } from "../src/lib/plan/store";

describe("place search (owner feedback: the search box should find places)", () => {
  it("normalizes mt / mtn / punctuation", () => {
    expect(normalize("Mt. Mansfield")).toBe("mount mansfield");
    expect(normalize("Bear Mtn (NY)")).toBe("bear mountain ny");
    expect(normalize("Camel's Hump")).toBe("camels hump");
  });

  it("suggests places as you type", () => {
    expect(suggestPlaces("mount wash").map((p) => p.slug)).toContain("mount-washington-tuckerman");
    expect(suggestPlaces("mt mansfield").map((p) => p.slug)).toContain("mount-mansfield");
    expect(suggestPlaces("hunter").map((p) => p.slug)).toContain("hunter");
    expect(suggestPlaces("bear mtn").map((p) => p.slug)).toEqual(expect.arrayContaining(["bear-mountain-ny", "bear-mountain-ct"]));
    expect(suggestPlaces("x")).toEqual([]);
  });

  it("finds place names inside a sentence, but not loose words", () => {
    // Two trailheads go up Mount Washington: Tuckerman Ravine and Ammonoosuc Ravine.
    expect(placesInText("big hike at Mount Washington saturday").map((l) => l.slug).sort()).toEqual(["ammonoosuc-ravine", "mount-washington-tuckerman"]);
    expect(placesInText("skiing at stowe this weekend").map((l) => l.slug)).toContain("stowe");
    expect(placesInText("big hike saturday back by 5")).toEqual([]);
  });

  it("a bare place name plans that place, with its activity", () => {
    const r = parseWithRules("Mount Washington", "2026-12-01");
    expect(r.places.sort()).toEqual(["ammonoosuc-ravine", "mount-washington-tuckerman"]);
    expect(r.activities).toEqual(["hike"]);
    expect(r.date).toBeNull();
  });
});

describe("creating a plan without a day (mock weather, no network)", () => {
  it("plans the named place on its best day this week instead of asking a question", async () => {
    const res = await createPlan({ text: "Mount Washington" });
    expect(res.kind).toBe("plan");
    const rec = getPlan(res.id)!;
    expect(rec.plan.request.dateFlex).toBe("any_day_this_week");
    expect(rec.plan.parseNote).toMatch(/best day in the next week/);
    expect(["mount-washington-tuckerman", "ammonoosuc-ravine"]).toContain(rec.plan.activities[0].best?.location.slug);
  });
});

describe("route names are searchable", () => {
  it("finds Algonquin at the Adirondak Loj trailhead and Gertrude's Nose at Minnewaska", () => {
    expect(suggestPlaces("algonquin").map((p) => p.slug)).toContain("mount-marcy");
    expect(placesInText("gertrudes nose saturday").map((l) => l.slug)).toContain("minnewaska");
    expect(suggestPlaces("mount pierce").map((p) => p.slug)).toContain("crawford-notch");
  });
});
