// The plan as stored in plans.result_json and sent to the UI. A slim copy of the engine output:
// no hourly weather, just what the plan view needs. Everything here was computed by the engine.
import type { ActivityKey } from "../activities";
import type { ActivityPlan, Backup, GearItem, Logistics, Route, ScoredOption, ScoreResult, Timing, TripRequest } from "../engine/types";
import { fmtDay, fmtTime } from "../format";
import type { SummaryFacts } from "../llm/summarize";
import type { PlanRun } from "../planService";

export type StoredOption = {
  activity: ActivityKey;
  date: string;
  location: { id: number; slug: string; name: string; region: string; state: string; lat: number; lon: number; websiteUrl: string | null };
  route: Route | null;
  driveMinutes: number;
  driveMethod: "ors" | "estimate";
  timing: Timing;
  result: ScoreResult;
};

export type StoredBackup = { type: Backup["type"]; option: StoredOption | null; reason: string };

export type StoredActivity = {
  activity: ActivityKey;
  best: StoredOption | null;
  backup: StoredBackup;
  options: StoredOption[];
  gear: GearItem[];
  logistics: Logistics | null;
  summary: string | null;
  summarySource: "llm" | "template" | null;
};

export type StoredPlan = {
  version: 1;
  createdAt: string;
  rawText: string | null;
  request: TripRequest;
  parseSource: "llm" | "rules" | "form";
  parseNote: string | null;
  dates: string[];
  start: { label: string; lat: number; lon: number };
  maxDriveMinutes: number;
  mode: "mock" | "live";
  forecastFetchedAt: string | null;
  winner: ActivityKey | null;
  verdict: string | null;
  activities: StoredActivity[];
};

export function slimOption(o: ScoredOption): StoredOption {
  const l = o.candidate.location;
  return {
    activity: o.candidate.activity,
    date: o.date,
    location: { id: l.id, slug: l.slug, name: l.name, region: l.region, state: l.state, lat: l.lat, lon: l.lon, websiteUrl: l.websiteUrl },
    route: o.candidate.route,
    driveMinutes: o.candidate.driveMinutes,
    driveMethod: o.candidate.driveMethod,
    timing: o.timing,
    result: o.result,
  };
}

function slimActivity(p: ActivityPlan): StoredActivity {
  return {
    activity: p.activity,
    best: p.best ? slimOption(p.best) : null,
    backup: { type: p.backup.type, option: p.backup.type === "none" ? null : slimOption(p.backup.option), reason: p.backup.reason },
    options: p.options.map(slimOption),
    gear: p.gear,
    logistics: p.logistics,
    summary: null,
    summarySource: null,
  };
}

export function toStoredPlan(run: PlanRun, extra: { rawText: string | null; parseSource: StoredPlan["parseSource"]; parseNote: string | null }): StoredPlan {
  return {
    version: 1,
    createdAt: new Date().toISOString(),
    rawText: extra.rawText,
    request: run.request,
    parseSource: extra.parseSource,
    parseNote: extra.parseNote,
    dates: run.dates,
    start: { label: run.start.label, lat: run.start.lat, lon: run.start.lon },
    maxDriveMinutes: run.maxDriveMinutes,
    mode: run.mode,
    forecastFetchedAt: run.forecastFetchedAt,
    winner: run.winner,
    verdict: run.verdict,
    activities: run.byActivity.map(slimActivity),
  };
}

const ACTIVITY_WORD: Record<ActivityKey, string> = { ski: "Skiing", hike: "Hiking", ride: "Road cycling" };

/** The only facts the summary writer may use (spec 8.3). */
export function summaryFacts(a: StoredActivity): SummaryFacts | null {
  const b = a.best;
  if (!b) return null;
  const strongest = [...b.result.factors].filter((f) => f.weight >= 10).sort((x, y) => y.weight * y.score - x.weight * x.score)[0];
  const weakest = [...b.result.factors].filter((f) => f.weight >= 10).sort((x, y) => x.score - y.score)[0];
  // Lead with the bigger story: a strength for good plans, the main drag for weak ones.
  const biggest = b.result.score >= 65 ? strongest : weakest;
  return {
    activity: ACTIVITY_WORD[a.activity],
    place: b.location.name,
    route: b.route?.routeName ?? null,
    day: fmtDay(b.date),
    score: b.result.score,
    label: b.result.label,
    biggestReason: biggest?.reason ?? "conditions",
    hardStop: b.result.hardStops[0] ?? null,
    leaveBy: fmtTime(b.timing.leaveBy),
    homeBy: fmtTime(b.timing.homeBy),
    // timing.turnaroundBy is the latest SAFE turnaround, not the planned one; the plan view shows it.
    turnaroundBy: null,
    backup: a.backup.option
      ? { place: a.backup.option.location.name, score: a.backup.option.result.score, when: a.backup.type === "alt_day" ? fmtDay(a.backup.option.date) : "same day" }
      : null,
    backupNote: a.backup.option ? null : a.backup.reason,
  };
}
