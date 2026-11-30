import { describe, expect, it } from "vitest";
import { numbersAreGrounded, numbersIn, templateSummary, type SummaryFacts } from "../src/lib/llm/summarize";
import { parseWithRules } from "../src/lib/llm/rulesParser";
import { tripRequestSchema } from "../src/lib/engine/types";

const facts: SummaryFacts = {
  activity: "Skiing",
  place: "Windham Mountain",
  route: null,
  day: "Sat, Dec 12",
  score: 78,
  label: "GOOD",
  biggestReason: "4.0 in. in the last 72 hours",
  hardStop: null,
  leaveBy: "7:10 AM",
  homeBy: "4:40 PM",
  turnaroundBy: null,
  backup: { place: "Belleayre Mountain", score: 71, when: "same day" },
  backupNote: null,
};

describe("summary grounding (spec 8.1)", () => {
  it("every number in the template summary appears in the input facts", () => {
    const s = templateSummary(facts);
    expect(numbersAreGrounded(s, facts)).toBe(true);
    expect(s).toContain("78");
    expect(s).toContain("Belleayre Mountain (71)");
  });

  it("rejects a summary that invents a number", () => {
    expect(numbersAreGrounded("Windham looks good (78) with 9 inches of new snow.", facts)).toBe(false);
    expect(numbersAreGrounded("Windham looks good (78). Leave by 7:10 AM.", facts)).toBe(true);
  });

  it("extracts numbers including decimals and clock times", () => {
    expect(numbersIn("2.5 hours, leave 7:10")).toEqual(["2.5", "7", "10"]);
  });

  it("no-go summaries lead with the hard stop and never say safe", () => {
    const s = templateSummary({ ...facts, score: 25, label: "NO-GO", hardStop: "Freezing rain during operating hours" });
    expect(s).toMatch(/no-go/);
    expect(s).toMatch(/freezing rain/);
    expect(s).not.toMatch(/\bsafe\b/i);
    expect(numbersAreGrounded(s, { ...facts, score: 25 })).toBe(true);
  });
});

describe("rule-based parser", () => {
  const today = "2026-12-01"; // Tuesday

  it("parses the spec's example request", () => {
    const r = parseWithRules("Saturday, max 2.5 hours drive from Waccabuc NY, skiing or a big hike, need to be home by 5.", today);
    expect(r.date).toBe("2026-12-05");
    expect(r.maxDriveMinutes).toBe(150);
    expect(r.mustBeBackBy).toBe("17:00");
    expect(r.activities).toEqual(["ski", "hike"]);
    expect(r.difficulty).toBe("hard");
    expect(tripRequestSchema.safeParse(r).success).toBe(true);
  });

  it("handles 'this weekend', bikes, kids and dogs", () => {
    const r = parseWithRules("easy bike ride this weekend with the kids and the dog", today);
    expect(r.dateFlex).toBe("weekend");
    expect(r.date).toBe("2026-12-05");
    expect(r.activities).toEqual(["ride"]);
    expect(r.difficulty).toBe("easy");
    expect(r.groupNotes).toEqual(["with kids", "with dog"]);
  });

  it("asks for the date when there isn't one, and defaults to all activities", () => {
    const r = parseWithRules("somewhere with views, avoid crowds", today);
    expect(r.date).toBeNull();
    expect(r.missingFields).toContain("date");
    expect(r.activities).toEqual(["ski", "hike", "ride"]);
    expect(r.preferences).toEqual(["views", "avoid crowds"]);
  });

  it("reads explicit times and earliest departure", () => {
    const r = parseWithRules("hike tomorrow, leave at 6am, back by 3:30pm, 90 minutes max", today);
    expect(r.date).toBe("2026-12-02");
    expect(r.earliestDeparture).toBe("06:00");
    expect(r.mustBeBackBy).toBe("15:30");
    expect(r.maxDriveMinutes).toBe(90);
  });
});
