// Prints a ranked list for a trip request (Milestone 3 "done when").
// Run: npm run rank                       → "Saturday, from Waccabuc, 150 min max", all activities
//      npm run rank -- --date 2026-12-05 --activities ski,hike --max 120 --back 17:00
//      npm run rank -- --mock              → generated weather, no network
const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
process.env.USE_MOCK_DATA = args.includes("--mock") ? "true" : "false";

async function main() {
  const { runPlan } = await import("../src/lib/planService");
  const { localParts } = await import("../src/lib/conditions/normalize");
  const { fmtDay, fmtTime } = await import("../src/lib/format");
  const { ACTIVITIES } = await import("../src/lib/activities");

  // Default date: the coming Saturday.
  const today = localParts(new Date()).date;
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7));
  const date = opt("date") ?? d.toISOString().slice(0, 10);

  const activities = (opt("activities") ?? "ski,hike,ride").split(",") as ("ski" | "hike" | "ride")[];
  const res = await runPlan({
    activities,
    date,
    dateFlex: "exact",
    start: null,
    maxDriveMinutes: Number(opt("max") ?? 150),
    mustBeBackBy: opt("back") ?? null,
    earliestDeparture: opt("leave") ?? null,
    difficulty: "any",
    groupNotes: [],
    passes: [],
    preferences: [],
    missingFields: [],
    places: [],
  });

  console.log(`${fmtDay(date)} · from ${res.start.label} · max ${res.maxDriveMinutes} min · ${res.mode} data · ${res.candidateCount} candidates\n`);
  for (const p of res.byActivity) {
    const label = ACTIVITIES.find((a) => a.key === p.activity)?.label;
    console.log(`== ${label} ==`);
    if (!p.best) {
      console.log(`  ${p.backup.reason}\n`);
      continue;
    }
    p.options.forEach((o, i) => {
      const route = o.candidate.route ? ` — ${o.candidate.route.routeName}` : "";
      const stop = o.result.hardStops[0] ? `  ⛔ ${o.result.hardStops[0]}` : "";
      console.log(
        `  ${i + 1}. ${String(o.result.score).padStart(3)} ${o.result.label.padEnd(8)} ${o.candidate.location.name}${route} · ${o.candidate.driveMinutes} min${stop}`,
      );
    });
    const b = p.best;
    console.log(`     Timing: leave ${fmtTime(b.timing.leaveBy)} → start ${fmtTime(b.timing.startActivity)} → end ${fmtTime(b.timing.activityEnd)} → home ${fmtTime(b.timing.homeBy)}`);
    console.log(`     Why: ${b.result.factors.slice(0, 3).map((f) => `${f.name} ${f.score} (${f.reason})`).join("; ")}`);
    console.log(`     Backup: ${p.backup.type === "none" ? p.backup.reason : `${p.backup.option.candidate.location.name} (${p.backup.option.result.score}) — ${p.backup.reason}`}`);
    console.log(`     Gear: ${p.gear.map((g) => g.item).join(", ")}\n`);
  }
  if (res.verdict) console.log(`Verdict: ${res.verdict}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});

export {};
