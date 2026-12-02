// Checks data/seed/*.json: required fields, Northeast bounds, unique slugs, sane elevations.
// Run: npm run seed:validate   (exits 1 on any error)
import fs from "node:fs";
import path from "node:path";
import type { z } from "zod";
import {
  foodStopsFile,
  rideStartsFile,
  skiAreasFile,
  trailheadsFile,
  type RideStartSeed,
  type SkiAreaSeed,
  type TrailheadSeed,
} from "../src/lib/data/seedSchema";

const SEED_DIR = path.join(process.cwd(), "data", "seed");
const errors: string[] = [];
const warnings: string[] = [];

function load<T extends z.ZodTypeAny>(file: string, schema: T): z.infer<T> | null {
  const raw: unknown = JSON.parse(fs.readFileSync(path.join(SEED_DIR, file), "utf8"));
  const result = schema.safeParse(raw);
  if (!result.success) {
    for (const issue of result.error.issues) {
      errors.push(`${file} → ${issue.path.join(".")}: ${issue.message}`);
    }
    return null;
  }
  return result.data;
}

const ski = load("ski_areas.json", skiAreasFile) ?? [];
const hikes = load("hikes.json", trailheadsFile) ?? [];
const rides = load("rides.json", rideStartsFile) ?? [];
const food = load("food_stops.json", foodStopsFile) ?? [];

// Unique slugs across all locations.
const all: (SkiAreaSeed | TrailheadSeed | RideStartSeed)[] = [...ski, ...hikes, ...rides];
const seen = new Map<string, number>();
for (const loc of all) seen.set(loc.slug, (seen.get(loc.slug) ?? 0) + 1);
for (const [slug, n] of seen) if (n > 1) errors.push(`duplicate slug "${slug}" (${n}×)`);

for (const loc of all) {
  const { elevation_base_ft: base, elevation_summit_ft: top } = loc;
  if (base !== null && top !== null && top <= base) {
    errors.push(`${loc.slug}: summit (${top}) must be higher than base (${base})`);
  }
  if (!loc.verified) warnings.push(`${loc.slug}: unverified (${loc.verify.join(", ") || "no detail"})`);
}

for (const area of ski) {
  const { vertical_ft: v } = area.ski;
  const { elevation_base_ft: base, elevation_summit_ft: top } = area;
  // Vertical should roughly equal summit − base (resorts round, so allow 150 ft slack).
  if (v !== null && base !== null && top !== null && Math.abs(top - base - v) > 150) {
    warnings.push(`${area.slug}: vertical ${v} ≠ summit−base ${top - base}`);
  }
  if (area.ski.typical_close_hour <= area.ski.typical_open_hour) {
    errors.push(`${area.slug}: close hour must be after open hour`);
  }
}

for (const th of hikes) {
  for (const r of th.routes) {
    if (r.summit_elevation_ft !== null && th.elevation_base_ft !== null) {
      const climb = r.summit_elevation_ft - th.elevation_base_ft;
      // Gain can exceed (ups and downs) but should not be far below summit − trailhead.
      if (r.elevation_gain_ft < climb * 0.8) {
        warnings.push(`${th.slug}/${r.route_name}: gain ${r.elevation_gain_ft} < summit−trailhead ${climb}`);
      }
    }
  }
}

for (const start of rides) {
  for (const r of start.routes) {
    const base = start.elevation_base_ft;
    if (r.max_elevation_ft !== null && base !== null) {
      if (r.max_elevation_ft < base) {
        errors.push(`${start.slug}/${r.route_name}: max elevation ${r.max_elevation_ft} is below the start (${base})`);
      } else if (r.elevation_gain_ft < (r.max_elevation_ft - base) * 0.8) {
        warnings.push(`${start.slug}/${r.route_name}: gain ${r.elevation_gain_ft} < high point − start ${r.max_elevation_ft - base}`);
      }
    }
  }
}

const slugs = new Set(all.map((l) => l.slug));
for (const f of food) {
  for (const s of f.near_slugs) if (!slugs.has(s)) errors.push(`food stop "${f.name}": unknown slug "${s}"`);
}

const routeCount = (xs: { routes: unknown[] }[]) => xs.reduce((n, x) => n + x.routes.length, 0);
console.log(
  `Seed files: ${ski.length} ski areas, ${hikes.length} trailheads (${routeCount(hikes)} routes), ` +
    `${rides.length} ride starts (${routeCount(rides)} routes), ${food.length} food stops`,
);
if (warnings.length) console.log(`\n${warnings.length} warning(s):\n  - ${warnings.join("\n  - ")}`);
if (errors.length) {
  console.error(`\n✗ ${errors.length} error(s):\n  - ${errors.join("\n  - ")}`);
  process.exit(1);
}
console.log("\n✓ Seed data valid");
