// Daily re-score job (spec Flow B): re-scores every saved plan with a future trip date.
// Run once:          npm run rescore
// Keep running (dev): npm run rescore -- --watch   → 6:00 AM and 6:00 PM America/New_York
// In production, Vercel Cron calls GET /api/rescore on the same schedule (see vercel.json).
import cron from "node-cron";

async function runOnce() {
  const { rescoreAll } = await import("../src/lib/plan/rescore");
  const started = new Date();
  const results = await rescoreAll();
  console.log(`[${started.toISOString()}] re-scored ${results.length} plan(s)`);
  for (const r of results) {
    const detail = r.result === "completed" ? "completed (trip date passed)" : r.result === "error" ? `error: ${r.error}` : r.result ? `${r.result.score} ${r.result.status}${r.result.note ? ` — ${r.result.note}` : ""}` : "skipped (outside forecast window)";
    console.log(`  plan ${r.id}: ${detail}`);
  }
}

if (process.argv.includes("--watch")) {
  console.log("Re-score scheduler running: 6:00 and 18:00 America/New_York. Ctrl-C to stop.");
  cron.schedule("0 6,18 * * *", () => void runOnce().catch((e: unknown) => console.error(e)), { timezone: "America/New_York" });
} else {
  runOnce().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}

export {};
