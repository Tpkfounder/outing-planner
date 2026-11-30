# Outing Planner (working name)

Plans skiing and hiking outings in the Northeast US. **`PROJECT_SPEC.md` is the source of truth**; read it first.

Current state: **Milestone 2** — conditions adapters (Open-Meteo, NWS, sunrise/sunset, drive time) with caching and mock mode, plus a debug page. Milestone 1 (schema, seed data, Explore map) is done.

## Requirements

- Node.js 20+ (this Mac has Node LTS in `~/.local/node`, added to `PATH` in `~/.zshrc`; open a new terminal after install)

## First-time setup

```bash
npm install
cp .env.example .env      # then fill in NWS_USER_AGENT with your contact email
npm run db:migrate        # create dev.db from drizzle/ migrations
npm run seed:validate     # check data/seed/*.json
npm run db:seed           # load seed data into dev.db
npm run dev               # http://localhost:3000/explore
```

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the app at http://localhost:3000 |
| `npm run seed:validate` | Validate seed files: required fields, Northeast bounds (lat 38.8–47.5, lon −80.5 to −66.9), unique slugs, elevations. Exits 1 on errors; lists unverified entries as warnings. |
| `npm run db:seed` | Clear and reload locations, ski details, hike routes and food stops. Keeps users and plans. |
| `npm run db:generate` | Create a new migration after editing `src/lib/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `dev.db` |
| `npm run db:reset` | Delete `dev.db`, migrate, and seed |
| `npm run conditions:check` | Fetch and normalize a 7-day forecast for every location and sanity-check it. Add `-- --live` to use the real APIs, `-- --mock` to force fixtures, or list slugs to check only those. In mock mode any network call fails the check. |
| `npm run cache:clear` | Empty `conditions_cache` so the next request fetches fresh data |
| `npm run typecheck` | TypeScript strict check |
| `npm run lint` | ESLint |

Tests (Vitest) and the re-score job arrive in Milestones 3 and 5.

## Seed data

Files live in `data/seed/`:

- `ski_areas.json` — one entry per ski area, with a `ski` block (vertical, trails, lifts, hours, passes).
- `hikes.json` — one entry per trailhead, with a `routes` array (a trailhead can hold several routes).
- `rides.json` — one entry per road-ride start, with a `routes` array (distance, climbing, surface, traffic, outbound heading).
- `food_stops.json` — refers to locations by `slug`.

Every location has `sources` (where the numbers came from), `verify` (what still needs checking) and `verified`.
`verified: true` means the coordinates and core stats were cross-checked against a cited source and nothing is left in `verify`.
The validator prints every unverified entry, so the list doubles as a to-do list.

## Conditions data (Milestone 2)

All external calls go through `src/lib/sources/` (one file per source) and are cached in the `conditions_cache` table.

| Source | File | Key needed | Notes |
|---|---|---|---|
| Open-Meteo | `openMeteo.ts` | none | Main hourly forecast at the location's elevation, 3 days back + 7 ahead, plus 850 hPa wind for summits. Free tier is non-commercial only. |
| National Weather Service | `nws.ts` | `NWS_USER_AGENT` (app name + your email) | Hourly cross-check and active alerts. If it fails, the app keeps going with a warning. |
| Sunrise/sunset | `sun.ts` | none | Calculated locally (`suncalc`). |
| Drive time | `routing.ts` | `ORS_API_KEY` (free at openrouteservice.org) | Without a key, uses a straight-line estimate (miles × 1.4 min), which runs short on mountain roads. |

**Mock mode** (`USE_MOCK_DATA=true`, the default) returns generated data in the same shape as the real APIs, with no network. The numbers are synthetic and not a forecast. Set `USE_MOCK_DATA=false` in `.env` to use live data.

**Debug pages:** `/debug/conditions` lists every location; `/debug/conditions/<slug>` shows the 7-day summary, hourly detail and raw responses. Map popups link to it ("Conditions").

The normalized shape is in `src/lib/conditions/types.ts`. Summit values use the lapse rate (3.5°F per 1,000 ft) for temperature and blend base wind toward 850 hPa wind by elevation. Both are tunable in `src/lib/config.ts`.

## Database

SQLite via Drizzle ORM (`@libsql/client`), file `dev.db`. Schema: `src/lib/db/schema.ts`.
Moving to Postgres later: queries carry over, but the schema file needs a `pgTable` version (Drizzle declares tables per database).

## Layout

```
data/seed/            seed JSON
drizzle/              generated SQL migrations
scripts/              validate-seed.ts, check-conditions.ts, clear-cache.ts
src/app/              pages and API routes (/explore, /api/locations)
src/components/       MapView (Leaflet), ExploreMap (activity switch + client-only loader)
src/lib/activities.ts the three activities (Ski, Hike, Road cycling); safe for client code
src/lib/config.ts     all tunable constants
src/lib/cache.ts      read-through cache on conditions_cache
src/lib/sources/      API adapters (openMeteo, nws, sun, routing) + mock fixtures
src/lib/conditions/   normalize raw data → 7-day Conditions per location
src/lib/db/           schema, client, seed loader, seed Zod schemas
src/lib/locations.ts  location queries shared by page and API
```

Note: this project uses Next.js 16 with Cache Components on. Pages that read the database call `connection()` so they run at request time. See `AGENTS.md`.
