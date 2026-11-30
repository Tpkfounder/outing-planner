// Fetches and normalizes conditions for every active location and checks the result.
// Run: npm run conditions:check            (uses USE_MOCK_DATA from .env, default mock)
//      npm run conditions:check -- --live  (forces live APIs)
//      npm run conditions:check -- hunter slide-mountain   (only these slugs)
// Milestone 2 "done when": every location shows a 7-day forecast, and mock mode works offline.
const args = process.argv.slice(2);
if (args.includes("--live")) process.env.USE_MOCK_DATA = "false";
if (args.includes("--mock")) process.env.USE_MOCK_DATA = "true";
const only = args.filter((a) => !a.startsWith("--"));

async function main() {
  // Imported after the env is set so config reads the right mode.
  const { db, schema } = await import("../src/lib/db/client");
  const { getLocationConditions } = await import("../src/lib/conditions");
  const { FORECAST_DAYS, isMockMode } = await import("../src/lib/config");

  // Prove mock mode needs no network: any fetch() call fails the check.
  if (isMockMode()) {
    globalThis.fetch = () => Promise.reject(new Error("network call in mock mode"));
  }

  const locs = (await db.select({ slug: schema.locations.slug }).from(schema.locations)).filter((l) => only.length === 0 || only.includes(l.slug));
  console.log(`Mode: ${isMockMode() ? "mock (no network)" : "live"} · ${locs.length} locations\n`);

  const failures: string[] = [];
  for (const { slug } of locs) {
    try {
      const c = await getLocationConditions(slug);
      if (!c) throw new Error("location not found");
      const problems: string[] = [];
      if (c.days.length < FORECAST_DAYS - 1) problems.push(`only ${c.days.length} days`);
      for (const d of c.days) {
        if (d.hours.length < 12) problems.push(`${d.date}: ${d.hours.length} hours`);
        const s = d.summary;
        if (s.minTempF < -50 || s.maxTempF > 115) problems.push(`${d.date}: temp out of range ${s.minTempF}..${s.maxTempF}`);
        if (s.maxGustMph < 0 || s.summitMaxGustMph > 200) problems.push(`${d.date}: wind out of range`);
        if (!(d.sunrise < d.sunset)) problems.push(`${d.date}: sunrise after sunset`);
      }
      const d0 = c.days[0];
      const line = d0
        ? `${d0.date} ${Math.round(d0.summary.minTempF)}–${Math.round(d0.summary.maxTempF)}°F, gust ${Math.round(d0.summary.maxGustMph)}, ` +
          `summit ${Math.round(d0.summary.summitMinTempF)}°F/${Math.round(d0.summary.summitMaxGustMph)} mph, snow72h ${d0.summary.snowLast72hIn}"`
        : "no days";
      const warn = c.warnings.length ? `  ⚠ ${c.warnings.join("; ")}` : "";
      if (problems.length) failures.push(`${slug}: ${problems.join(", ")}`);
      console.log(`${problems.length ? "✗" : "✓"} ${slug.padEnd(28)} ${c.days.length} days · ${line}${warn}`);
    } catch (err) {
      failures.push(`${slug}: ${err instanceof Error ? err.message : String(err)}`);
      console.log(`✗ ${slug.padEnd(28)} ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  if (failures.length) {
    console.error(`\n✗ ${failures.length} location(s) failed:\n  - ${failures.join("\n  - ")}`);
    process.exit(1);
  }
  console.log(`\n✓ All ${locs.length} locations have a ${FORECAST_DAYS}-day normalized forecast`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});

export {};
