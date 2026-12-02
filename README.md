# Outing Planner (working name)

Plans skiing, hiking and road-cycling outings in the Northeast US. **`PROJECT_SPEC.md` is the source of truth**; read it first (section 3a describes the current setup).

**Live site:** https://tpkfounder.github.io/outing-planner/ (published from `main` by GitHub Actions).

## How it works

It's a static website: no server, no database, no accounts, no API keys.

- **Weather** comes straight from Open-Meteo in your browser and is cached on the device for 2 hours.
- **Plans, saved trips and settings** are stored in the browser (`localStorage`), so they're per device.
- **Saved trips are re-scored** whenever you open the app (if the last score is more than 3 hours old).
- **Drive times** are estimates (straight-line distance × a road factor ÷ average speed), set in `src/lib/config.ts`.
- **Requests** are read by a rule-based parser (`src/lib/llm/rulesParser.ts`). Summaries come from a template built only from computed numbers.

## Run it locally

Needs Node.js 20+ (this Mac has it in `~/.local/node`; open a new terminal after install).

```bash
npm install
npm run dev        # http://localhost:3000
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local site at http://localhost:3000 |
| `npm run build` | Static build into `out/` (add `NEXT_PUBLIC_BASE_PATH=/outing-planner` to match GitHub Pages) |
| `npm test` | Vitest: scoring, timing, gear, planner, summary grounding and parser |
| `npm run seed:validate` | Checks `data/seed/*.json`: Northeast bounds, required fields, unique slugs, elevations; lists unverified entries |
| `npm run conditions:check` | Fetches and checks a 7-day forecast for every location (`-- --mock` for generated data, no network) |
| `npm run rank` | Ranked list for Saturday from home (`-- --date YYYY-MM-DD --activities ski,hike --max 120 --back 17:00 --mock`) |
| `npm run typecheck` / `npm run lint` | TypeScript strict check / ESLint |

## Publishing

Every push to `main` runs `.github/workflows/pages.yml`, which validates the seed data, runs the tests, builds, and publishes to GitHub Pages. The run shows under the repo's **Actions** tab.

## Seed data

`data/seed/`: `ski_areas.json`, `hikes.json` (trailheads with routes), `rides.json` (ride starts with routes), `food_stops.json`. Each location has `sources`, `verify` (what still needs checking) and `verified`. Edit a file, run `npm run seed:validate`, then push.

## Code layout

```
data/seed/              seed JSON (the location catalog)
src/app/                pages: / (home), /plan, /explore, /settings, /debug, /about, /offline
src/components/         ChatBox, PlanView, PlanMap, ScoreTrend, MapView, …
src/lib/config.ts       all tunable weights, thresholds and estimates
src/lib/engine/         scoring, timing, gear, backup, planner (pure, tested)
src/lib/data/           catalog built from seed JSON; seed Zod schemas
src/lib/sources/        Open-Meteo (batched, cached), sunrise/sunset, drive estimate, mock data
src/lib/conditions/     raw weather → 7-day normalized conditions
src/lib/plan/           create / save / swap / re-score plans; on-device store
src/lib/llm/            rule-based request parser and template summary
scripts/                validate-seed, check-conditions, rank, make-icons
tests/                  Vitest suites
```

Note: this project uses Next.js 16 with static export (`output: "export"` in `next.config.ts`). See `AGENTS.md`.
