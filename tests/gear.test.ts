import { describe, expect, it } from "vitest";
import { buildGear, buildLogistics, HIKE_FOOTER } from "../src/lib/engine/gear";
import { scoreOption } from "../src/lib/engine/planner";
import { hikeRoute, makeCandidate, makeDay, makeLocation, makeRequest, WEDNESDAY } from "./fixtures";
import type { TripRequest } from "../src/lib/engine/types";

function gearFor(activity: "ski" | "hike" | "ride", day: ReturnType<typeof makeDay>, req: Partial<TripRequest> = {}, candidateOver = {}) {
  const c = makeCandidate({ activity, days: [day], ...candidateOver });
  const r = makeRequest(req);
  const o = scoreOption(c, day.date, r)!;
  return { items: buildGear(o, r), option: o };
}

describe("gear engine", () => {
  it("hiking base kit is always there", () => {
    const { items } = gearFor("hike", makeDay("2026-10-07", { all: { summitTempF: 50 }, sunset: "18:30" }), {}, { location: makeLocation({ type: "trailhead", ski: null }) });
    expect(items.map((g) => g.item)).toEqual(expect.arrayContaining(["Water", "Snacks", "Headlamp", "First aid kit", "Layers"]));
  });

  it("freezing summit adds insulation, hat, gloves and warmers", () => {
    const { items } = gearFor("hike", makeDay(WEDNESDAY, { all: { summitTempF: 20 } }), {}, { location: makeLocation({ type: "trailhead", ski: null }) });
    expect(items.map((g) => g.item)).toEqual(expect.arrayContaining(["Insulated layer", "Hat", "Gloves", "Hand warmers"]));
  });

  it("icy trail adds microspikes", () => {
    const { items } = gearFor("hike", makeDay(WEDNESDAY, { summary: { snowLast72hIn: 4 } }), {}, { location: makeLocation({ type: "trailhead", ski: null }) });
    expect(items.map((g) => g.item)).toContain("Microspikes");
  });

  it("turnaround within 90 min of sunset makes the headlamp required", () => {
    const day = makeDay(WEDNESDAY, { sunset: "16:20" });
    const { items } = gearFor("hike", day, {}, { route: hikeRoute({ distanceMi: 10, elevationGainFt: 3500 }), location: makeLocation({ type: "trailhead", ski: null }) });
    const lamp = items.find((g) => g.item.startsWith("Headlamp"));
    expect(lamp?.required).toBe(true);
  });

  it("dog in the group adds leash and water", () => {
    const { items } = gearFor("hike", makeDay("2026-10-07", { sunset: "18:30" }), { groupNotes: ["with dog"] }, { location: makeLocation({ type: "trailhead", ski: null }) });
    expect(items.map((g) => g.item)).toEqual(expect.arrayContaining(["Leash", "Dog water and bowl"]));
  });

  it("very cold ski day adds face mask and warmers", () => {
    const { items } = gearFor("ski", makeDay(WEDNESDAY, { all: { tempF: 8 } }));
    expect(items.map((g) => g.item)).toEqual(expect.arrayContaining(["Face mask", "Hand and toe warmers"]));
  });

  it("Presidential above-treeline hikes link the Observatory and, in winter, the Avalanche Center", () => {
    const { option } = gearFor("hike", makeDay(WEDNESDAY), {}, {
      route: hikeRoute({ exposure: "above_treeline" }),
      location: makeLocation({ type: "trailhead", ski: null, region: "White Mountains", state: "NH" }),
    });
    const l = buildLogistics(option);
    expect(l.safetyLinks.map((s) => s.label).join(" ")).toMatch(/Observatory.*Avalanche/);
    expect(l.footer).toBe(HIKE_FOOTER);
  });
});
