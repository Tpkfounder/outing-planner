# Northeast Outing Planner — Project Spec

> **Working name:** `outing-planner` (placeholder, rename later)
> **Owner:** Tom Koetzner / TPK Labs
> **Status:** Starting from scratch, Milestone 1

---

## 0. How to use this file with Claude Code

1. Create an empty project folder, put this file in it as `PROJECT_SPEC.md`, and open Claude Code there.
2. First prompt:
   > Read PROJECT_SPEC.md fully. Then build **Milestone 1 only** (section 12). Before writing code, show me your plan and the folder structure. Ask me if anything in the spec is unclear or contradicts itself.
3. After each milestone, test it yourself, then prompt:
   > Milestone N works. Update the "Progress log" at the bottom of PROJECT_SPEC.md, then start Milestone N+1.
4. To change direction, **edit this file first** and then tell Claude Code what changed. The spec is the source of truth. Code follows the spec.

**Rules for Claude Code on this project:**
- Build one milestone at a time. Don't skip ahead.
- Every external API call goes through a single adapter module (section 7), so sources can be swapped.
- Never let the LLM invent conditions, scores, distances or times. The LLM only parses requests and writes friendly summaries of numbers the engine has already computed (section 8).
- When you can't verify a fact (coordinates, API terms, rate limits), flag it in a `// VERIFY:` comment and list it in the Progress log.
- Prefer simple, readable code over clever code. The owner will be making adjustments.

---

## 1. Product summary

A web app (usable on phone and desktop) that plans outdoor outings in the Northeast US.

The user describes what they want in plain language:
> "Saturday, max 2.5 hours drive from Waccabuc NY, skiing or a big hike, need to be home by 5."

The app returns **one clear recommended plan** with:
- **Where** to go (a specific ski area or a specific trail/route)
- **Go/no-go score** (0–100) with the reasoning shown
- **Timing:** leave-by time, drive time, arrival, hard deadlines (lift close, sunset, turnaround)
- **Backup plan:** a fallback spot or day if conditions turn
- **Gear and logistics:** a packing list based on conditions, parking, passes or permits, a food stop

After a plan is saved, the app **re-scores it every day** until the trip date and shows how the score has changed ("82 → 64: rain moving in Saturday afternoon. Plan B: Windham.").

### What makes it different
**Northeast-local depth.** National apps (AllTrails, OpenSnow, OnTheSnow, Komoot) each cover one activity everywhere. This app covers several activities in one region, with local detail: official state/county park maps, NY DEC rules, backcountry info, mud season, ice on summits, and local food stops.

### Launch scope
- **Region:** the full Northeast (NY, NJ, CT, MA, RI, VT, NH, ME, northeast PA). Seed data starts dense in the Hudson Valley, Catskills, Adirondacks, Green Mountains and White Mountains.
- **Activities at launch:** Skiing (resort), Hiking and Road cycling. The user can switch between activities on any plan and on the map (owner decision 2026-11-26).
- **Later:** Backcountry ski info layer, mountain biking / gravel.
- **Users:** the general public. The owner is user #1, then about 10 beta testers this winter.
- **Revenue:** undecided. Build so that a freemium tier is easy to add later (section 11).

---

## 2. Core user flows

### Flow A: Plan a trip (chat)
1. User types a request in a chat box on the home screen.
2. Backend sends the text to the LLM **intent parser**, which returns a structured `TripRequest` (section 5).
3. If no day is given, the app plans the best day in the coming week and says so. (Changed 2026-12-02: the original "ask one follow-up question" looked to the owner like the search box did nothing.) The start defaults to home, or to the phone's current location if the user chose "My location".
3b. **Place search** (added 2026-12-02): the box also works as a search. Matching places and routes show as you type, and a place name in the text ("Mount Washington", "hunter mtn") plans just that place, whatever the drive.
4. **Candidate search:** find every location matching the activity within the max drive time.
5. **Conditions fetch:** get the forecast and conditions for each candidate (cached).
6. **Scoring engine** scores each candidate (section 6).
7. Pick the top candidate as the plan, and choose a backup (section 6.5).
8. **Timing engine** computes leave-by, arrival and deadlines (section 6.4).
9. **Gear engine** builds the packing list from rules (section 6.6).
10. The LLM writes a **2–3 sentence summary** using only the computed numbers.
11. Show the plan card. The user can **Save**, **Swap to backup**, **See other options** (top 5 list), or **Switch activity** (Ski / Hike / Road cycling). Switching shows the best plan for that activity on the same date, with its own timing, reasons, backup and gear.

### Flow B: Saved trip, daily re-score
- A scheduled job runs every morning (6:00 AM ET) and once in the evening.
- It re-fetches conditions and re-scores every saved plan with a future date.
- Each score is stored in `plan_score_history`.
- The plan view shows a small score trend chart and a "what changed" line.
- If the score falls below 50, or the backup now scores higher, flag the plan "Reconsider" and suggest a swap.

### Flow C: "Today's best" card (Milestone 6)
- Home screen card: the best outing for today and for the coming weekend, near the user's home base.
- One tap turns it into a full plan (Flow A with the fields pre-filled).

### Flow D: Smart alerts (Milestone 7)
- Opt-in alerts, sent only when conditions are unusually good: "8–12 in. expected at Jay Peak Friday night", "Perfect hiking window Sunday: clear, 45°F, light wind at summit".
- Hard limit: no more than 2 alerts per user per week by default.

---

## 3. Tech stack

| Layer | Choice | Why |
|---|---|---|
| Framework | **Next.js (App Router) + TypeScript** | One codebase for frontend and API routes; easy deploy |
| Styling | **Tailwind CSS** | Fast to adjust |
| Maps | **Leaflet + react-leaflet**, GeoJSON | Already used in the hiking platform project |
| Charts | **Chart.js** (react-chartjs-2) | Already familiar |
| Database | **SQLite** via **Drizzle ORM** for dev | Simple; switch to Postgres (e.g. Neon/Supabase) for production without rewriting queries |
| LLM | **Anthropic API** (`@anthropic-ai/sdk`) | Intent parsing + summaries. Model name lives in an env var |
| Scheduling | `node-cron` script in dev; a hosted cron (Vercel Cron or similar) in prod | Daily re-score job |
| Validation | **Zod** | Validate LLM output and API responses |
| Testing | **Vitest** | Unit tests for the scoring, timing and gear engines |
| Mobile | **PWA** (manifest + service worker) | Add to home screen on iPhone; no app store needed at first |

Things to avoid in the MVP: user accounts (use one local user until Milestone 5), payments, native apps, microservices.

### 3a. Static site, no sign-ups (owner decision 2026-12-02 — overrides parts of sections 3, 7, 8 and 11)
The owner doesn't want to create any accounts (hosting, database, email, API keys). The app is therefore a **static site on GitHub Pages**, built by GitHub Actions from the public repo.
- **Everything runs in the browser.** The engine (section 6) is unchanged and still pure. Seed data ships as JSON. Weather comes straight from **Open-Meteo** (no key, CORS allowed), batched into a few requests and cached in `localStorage` for 2 hours.
- **No database.** Plans, saved trips, score history and settings live in the browser's `localStorage`, so they're per device.
- **Re-scoring (Flow B)** happens when the app is opened: saved plans scored more than 3 hours ago are re-scored then. There's no server cron.
- **No LLM.** Requests are parsed by the rule-based parser; summaries use the template. `ANTHROPIC_*` is removed. The grounding test stays.
- **No NWS calls or routing API.** NWS needs a User-Agent the browser can't set, and routing needs a key. Plans link to the NWS point forecast instead, and drive times are an estimate: straight-line miles × road factor, with the first 40 road miles at 40 mph and the rest at highway speed, plus overhead (`DRIVE_ESTIMATE` in `config.ts`).
- **No login.** The site is public; everything personal stays on the device.
- **Starting from** box (owner request 2026-12-02, replacing the earlier Home / My location switch): type a town or ZIP code and pick a suggestion. The lookup uses Open-Meteo's free geocoding API, no key, Northeast states only. Plans and Today's best update right away. A 📍 button uses the phone's GPS instead. It's saved on the device (same as the Settings home base). The map keeps its "Locate me" button and you-are-here dot.
- **Mock mode** stays for tests and offline work (Settings toggle, or `USE_MOCK_DATA=true` in scripts).
- Still possible later, if accounts are ever wanted: a server, Postgres or Turso, Claude summaries, and email alerts. The engine code doesn't change.

---

## 4. Folder structure

```
outing-planner/
├── PROJECT_SPEC.md
├── README.md
├── .env.example
├── drizzle.config.ts
├── src/
│   ├── app/                      # Next.js pages + API routes
│   │   ├── page.tsx              # Home: chat box + today's best + saved trips
│   │   ├── plan/[id]/page.tsx    # Plan detail view
│   │   ├── explore/page.tsx      # Map of all locations
│   │   └── api/
│   │       ├── plan/route.ts     # POST: chat text -> plan
│   │       ├── plans/route.ts    # GET saved plans, POST save
│   │       ├── rescore/route.ts  # POST: trigger re-score (cron hits this)
│   │       └── locations/route.ts
│   ├── lib/
│   │   ├── db/                   # schema.ts, client.ts, seed.ts
│   │   ├── sources/              # API adapters (one file per source)
│   │   │   ├── nws.ts
│   │   │   ├── openMeteo.ts
│   │   │   ├── snow.ts
│   │   │   ├── routing.ts
│   │   │   └── sun.ts
│   │   ├── conditions/           # normalize source data -> Conditions object
│   │   ├── engine/
│   │   │   ├── score/
│   │   │   │   ├── ski.ts
│   │   │   │   ├── hike.ts
│   │   │   │   ├── ride.ts
│   │   │   │   └── common.ts
│   │   │   ├── timing.ts
│   │   │   ├── backup.ts
│   │   │   ├── gear.ts
│   │   │   └── planner.ts        # orchestrates everything
│   │   ├── llm/
│   │   │   ├── parseIntent.ts
│   │   │   ├── summarize.ts
│   │   │   └── prompts.ts
│   │   ├── cache.ts
│   │   └── config.ts             # all weights + thresholds live here
│   └── components/               # PlanCard, ScoreBadge, ScoreTrend, MapView, ChatBox, GearList
├── data/
│   └── seed/
│       ├── ski_areas.json
│       ├── hikes.json
│       ├── rides.json
│       └── food_stops.json
├── scripts/
│   ├── rescore.ts                # daily job
│   └── validate-seed.ts          # checks coordinates fall inside the Northeast bounds
└── tests/
    ├── score.ski.test.ts
    ├── score.hike.test.ts
    ├── score.ride.test.ts
    ├── timing.test.ts
    └── gear.test.ts
```

---

## 5. Data model

Use Drizzle schema in `src/lib/db/schema.ts`. Fields below are the starting point. Add fields as needed but keep the names.

### `users`
- `id`, `name`, `home_label` (e.g. "Waccabuc, NY"), `home_lat`, `home_lon`
- `max_drive_minutes_default` (default 150)
- `units` ("imperial" default)
- `created_at`

### `locations`
One row per place you can go.
- `id`, `slug`, `name`, `type`: `"ski_area" | "trailhead" | "ride_start"`
- `state`, `region` (e.g. "Catskills", "White Mountains", "Hudson Highlands")
- `lat`, `lon`, `elevation_base_ft`, `elevation_summit_ft`
- `managing_agency` (e.g. "NY DEC", "USFS White Mountain NF", "Westchester County Parks")
- `official_map_url` (nullable), `website_url`
- `parking_notes`, `pass_or_permit_notes`
- `tags` (JSON array: "dog_friendly", "kid_friendly", "fire_tower", "night_skiing"…)
- `is_active` (boolean)

### `ski_details` (1:1 with ski_area locations)
- `vertical_ft`, `trail_count`, `lift_count`, `snowmaking_pct` (approx)
- `typical_open_hour`, `typical_close_hour` (e.g. 9, 16)
- `pass_affiliations` (JSON: "Epic", "Ikon", "Indy", none)
- `terrain_mix` (JSON: beginner/intermediate/advanced %)

### `hike_details` (many per trailhead location; one row per named route — owner decision 2026-11-26)
- `route_name`, `distance_mi`, `elevation_gain_ft`, `route_type` ("loop", "out_and_back", "point_to_point")
- `difficulty` ("easy" | "moderate" | "hard" | "very_hard")
- `exposure` ("sheltered" | "partial" | "above_treeline")
- `summit_elevation_ft`
- `seasonal_notes` (mud season, ice, closures)
- `geojson_track` (nullable; added later)

### `ride_details` (many per ride_start location; one row per named road route)
- `route_name`, `distance_mi`, `elevation_gain_ft`, `route_type` ("loop", "out_and_back", "point_to_point")
- `difficulty` ("easy" | "moderate" | "hard" | "very_hard")
- `surface` ("paved" | "mostly_paved")
- `traffic` ("low" | "moderate" | "high"), typical weekend traffic
- `outbound_heading_deg` (0–359): rough compass direction of the first half of the ride. Used for "wind vs route" until GPX tracks exist.
- `max_elevation_ft` (nullable): highest point, for temperature lapse on big climbs
- `seasonal_notes` (road closures, sand in spring, summit roads)
- `geojson_track` (nullable; added later from GPX)

### `food_stops`
- `id`, `name`, `lat`, `lon`, `near_location_ids` (JSON), `kind` ("breakfast", "apres", "brewery", "deli"), `notes`

### `conditions_cache`
- `key` (source + lat/lon rounded to 2 decimals + date), `source`, `payload_json`, `fetched_at`, `expires_at`

### `trip_requests`
Stores the parsed request so plans can be re-scored later.
- `id`, `user_id`, `raw_text`, `parsed_json` (the `TripRequest`), `created_at`

### `plans`
- `id`, `user_id`, `trip_request_id`
- `trip_date`, `activity` ("ski" | "hike" | "ride")
- `primary_location_id`, `backup_location_id`, `backup_type` ("alt_location" | "alt_day")
- `current_score`, `status`: `"draft" | "saved" | "reconsider" | "completed" | "cancelled"`
- `timing_json`, `gear_json`, `summary_text`
- `created_at`, `updated_at`

### `plan_score_history`
- `id`, `plan_id`, `scored_at`, `score`, `backup_score`, `factors_json`, `change_note`

### `TripRequest` (TypeScript type + Zod schema, the LLM's output)
```ts
type TripRequest = {
  activities: ("ski" | "hike" | "ride")[]; // one or more; the engine compares across them
  date: string | null;                      // ISO date; null if missing
  dateFlex: "exact" | "weekend" | "any_day_this_week";
  start: { label: string; lat?: number; lon?: number } | null; // default = user home
  maxDriveMinutes: number | null;           // default = user setting
  mustBeBackBy: string | null;              // "17:00"
  earliestDeparture: string | null;         // "06:00"
  difficulty: "easy" | "moderate" | "hard" | "any";
  groupNotes: string[];                     // "with my kid", "with dog", "beginner skier"
  passes: string[];                         // "Ikon", "Epic", "Indy"
  preferences: string[];                    // "fire tower", "avoid crowds", "views"
  missingFields: string[];                  // what the parser could not determine
};
```

---

## 6. The engine (deterministic, no LLM)

All weights, thresholds and constants live in `src/lib/config.ts` so the owner can tune them without hunting through code.

### 6.1 Scoring structure (all activities)
```
score = clamp(0, 100, weighted_sum(factor_scores) - drive_penalty - preference_penalties)
```
- Each factor returns `{ name, score: 0–100, weight, reason: string }`.
- **Hard stops** override the score. If any hard stop fires, the score becomes ≤ 25 and the plan is labeled **NO-GO**, with the reason shown first.
- **Labels:** 80–100 **GREAT**, 65–79 **GOOD**, 50–64 **MARGINAL**, 26–49 **POOR**, ≤25 **NO-GO**.
- Always return the full factor list, so the UI can show "why".

### 6.2 Ski score (`engine/score/ski.ts`)
| Factor | Default weight | Notes |
|---|---|---|
| New snow, last 72h | 25 | 0 in → 30 pts, 3 in → 60, 6 in → 85, 10+ in → 100 |
| Snow expected during the trip day | 10 | Light snow during the day is a plus |
| Base / surface quality proxy | 15 | Days since the last rain or freeze-thaw cycle; recent rain = icy |
| Temperature | 15 | Ideal 18–32°F. Penalize below 5°F wind chill and above 40°F (slush) |
| Wind | 15 | Summit gusts > 35 mph = lift-hold risk; > 50 mph = heavy penalty |
| Rain / freezing rain | 15 | Any rain on the day = big penalty |
| Crowd proxy | 5 | Saturday/holiday penalty; small mountains near NYC are hit hardest |
| Mountain size | 10 | **Added 2026-11-30** (Milestone 3): vertical 300 ft → 30, 1,000 → 60, 2,000 → 90, 3,000+ → 100. Without it, a 400 ft hill near home outranked the Catskills. Set the weight to 0 in `config.ts` to remove it. |

Rain also costs a direct penalty (10 points + 40 per inch, max 30) on top of the factor, so a rainy day can't land in MARGINAL on the other factors alone.

Night-skiing areas still default to a daytime plan, ending by 4 PM (`SKI.dayCloseHour`).

**Hard stops (ski):** freezing rain during operating hours; sustained summit wind > 50 mph; the area is known closed (out of season).

**Note:** resort-reported open terrain is not available at first. Leave a factor slot `open_terrain_pct` with weight 0 and a TODO. Add it once a reliable, permitted source is found.

### 6.3 Hike score (`engine/score/hike.ts`)
| Factor | Default weight | Notes |
|---|---|---|
| Precipitation | 25 | Probability and amount during the hiking window |
| Summit wind | 15 | Use summit elevation. Above-treeline routes get double weight here |
| Temperature / wind chill | 15 | At summit elevation, using the lapse rate (~3.5°F per 1,000 ft) |
| Sky / visibility | 15 | Cloud cover + fog; matters more if "views" is in preferences |
| Daylight fit | 15 | Is there enough daylight for the estimated duration + buffer? |
| Trail surface | 10 | Recent rain = mud; snow/ice = microspikes needed (not a fail, but a gear flag and a small penalty for "easy" requests) |
| Crowd proxy | 5 | Popular trailheads on weekends (parking fills early) |

**Hard stops (hike):** thunderstorms forecast during the window on an exposed route; wind chill below −10°F on an above-treeline route; not enough daylight even with an early start; known trail or road closure.

**Seasonal closures (all activities, added 2026-12-02):** a route may list `closures` with a date window (MM-DD, may wrap the new year) and an effect.
- `closed` is a hard stop. The message shows first: "Closed for the season: Bear Notch Road (about Nov 15–May 15; check before you go)".
- `extra_miles` (a gated road) adds round-trip miles to the hike's duration, with a warning; it isn't a hard stop.
- Dates are approximate and must be verified with the managing agency.

**Seasonal rule:** mud season (roughly mid-March to Memorial Day, VERIFY by state) flags high-elevation trails in VT/NH/Adirondacks with a warning, since agencies ask hikers to avoid them.

### 6.3b Ride score (`engine/score/ride.ts`) — road cycling
| Factor | Default weight | Notes |
|---|---|---|
| Precipitation | 20 | Probability and amount during the ride window; wet roads count even after rain stops |
| Temperature | 20 | Ideal 55–75°F. Use `max_elevation_ft` lapse for big climbs. Penalize below 40°F and above 88°F |
| Wind vs route | 20 | Wind speed and direction vs `outbound_heading_deg`. Headwind on the way home is worse than on the way out |
| Road surface | 15 | Hours below freezing before the start → frost/ice in shade; recent rain; spring sand (Mar–Apr) |
| Daylight fit | 10 | Ride duration + buffer must end before sunset |
| Traffic | 10 | From `traffic` + weekend/holiday; scenic roads busier on fall weekends |
| Sky | 5 | Sun vs overcast; low weight |

**Hard stops (ride):** thunderstorms during the window; road temperature below freezing with recent precipitation (black ice); sustained wind > 25 mph; known road closure (e.g. summit roads closed for the season); not enough daylight.

**Default plan start:** rides start from home when the route start is within 20 min of home; otherwise drive like the other activities. The timing engine may push the start later on cold mornings to wait for roads to warm.

### 6.4 Timing engine (`engine/timing.ts`)
- **Drive time:** from the routing adapter (section 7). Add a `drive_buffer_minutes` (default 15).
- **Hike duration estimate:** Naismith's rule: `hours = distance_mi / 2.5 + elevation_gain_ft / 2000`, then × difficulty factor (easy 1.0, moderate 1.1, hard 1.2, very_hard 1.3), plus × 1.25 if `groupNotes` mentions kids, plus × 1.2 in winter conditions.
- **Ski window:** lift open → close from `ski_details`; the default plan is "first chair + 30 min" to "close – 30 min".
- **Ride duration estimate:** `hours = distance_mi / avg_speed_mph + elevation_gain_ft / climb_ft_per_hour` (defaults in `config.ts`: 14 mph, 1,500 ft/h), plus 10 min per hour for stops. Out-and-back rides get a turnaround time like hikes.
- **Hike turnaround time:** `sunset – (descent time + 45 min safety buffer)`. Descent time ≈ 40% of the total estimate.
- **Leave-by:** `target_start – drive_time – buffer`. If leave-by is before `earliestDeparture`, adjust and recalculate.
- **Back-home time:** `end + drive_time + buffer`. If this is later than `mustBeBackBy`, the candidate fails or is shortened (shorter route or partial ski day). Say so in the reasons.
- **Sunrise/sunset:** from the sun adapter.

Output:
```ts
type Timing = {
  leaveBy: string; arrive: string; startActivity: string;
  turnaroundBy?: string; activityEnd: string; homeBy: string;
  driveMinutes: number; sunrise: string; sunset: string;
  warnings: string[];
};
```

### 6.5 Backup engine (`engine/backup.ts`)
Pick the backup in this order:
1. **Alternate location, same day:** the highest-scoring candidate that is (a) a different location, (b) ideally in a different weather zone (more than 25 mi away, or a different region), and (c) within the drive limit. It must score ≥ 50.
2. **Alternate day:** if `dateFlex` allows, the same location on the best other day in the window.
3. If nothing scores ≥ 50, say so plainly: "No good backup this weekend. Consider postponing."

### 6.6 Gear engine (`engine/gear.ts`)
Rule-based. Each rule is `{ when: (conditions, request, location) => boolean, items: string[], reason: string }`. Starting rules:
- Base kit for hiking: water, snacks, map/phone + battery, headlamp, first aid, layers.
- Summit temp < 32°F → insulated layer, hat, gloves, hand warmers.
- Snow/ice likely on the trail → microspikes, gaiters.
- Above-treeline + wind > 25 mph → shell jacket, goggles, face covering.
- Precipitation > 40% → rain shell, pack cover, dry change of clothes in the car.
- Ski + temp < 15°F → face mask, goggles, hand/toe warmers.
- Ski + spring conditions (> 40°F) → lighter layers, sunscreen.
- Planned finish within 90 min of sunset → headlamp flagged as **required**. (Was "turnaround"; the computed turnaround is the latest safe one, always ≥ 45 min before sunset, so the rule never fired. Changed 2026-11-30.)
- Kids in the group → extra snacks, extra layers.
- Dog in the group → dog water, leash; check `tags` for dog policy.
- Base kit for road cycling: helmet, water bottles, spare tube, pump/CO2, tire levers, phone, ID/cash.
- Ride + temp < 45°F → thermal gloves, shoe covers, wind jacket, base layer.
- Ride + precipitation > 30% → rain jacket, fenders if available.
- Ride + ends within 60 min of sunset (or overcast) → front and rear lights flagged as **required**.
- Ride + temp > 80°F → extra bottle, electrolytes, sunscreen.

Logistics section: parking notes, pass/permit notes, the nearest `food_stops` on the way home, and an `official_map_url` link if there is one.

### 6.7 Multi-activity comparison
If `activities` contains more than one activity, score each and show **the best of each**, with a one-line verdict ("Skiing wins Saturday: 6 in. fresh at Gore, while summits are windy and roads are icy."). The plan view has an activity switch (Ski / Hike / Road cycling) so the user can flip between the best plan for each. This comparison is a core feature of the product.

---

## 7. Data sources (adapters in `src/lib/sources/`)

Each adapter exports typed functions, handles errors, and uses `cache.ts`. Every adapter has a `mock` mode (env `USE_MOCK_DATA=true`) that returns fixture data, so the app works offline and in tests.

| Adapter | Source | Use | Notes |
|---|---|---|---|
| `nws.ts` | National Weather Service API (`api.weather.gov`) | Hourly forecast, gridded data, alerts | Free. Requires a `User-Agent` header with contact info. Two-step: `/points/{lat},{lon}` → forecast URLs. Cache the points lookup for ~30 days. |
| `openMeteo.ts` | Open-Meteo | Elevation-specific temp/wind (including wind direction, needed for rides), snowfall, multi-day | **VERIFY license:** the free tier is for non-commercial use. Fine for development; needs a paid plan if the app makes money. |
| `snow.ts` | NOAA NOHRSC (National Snow Analyses) and/or forecast snowfall totals | Recent snowfall, snow depth | Start with forecast snowfall from Open-Meteo/NWS; add observed NOHRSC data later. Reuse logic from the NE snow project where possible. |
| `routing.ts` | OpenRouteService (free key) for dev; consider Mapbox/Google later | Drive time from home to each location | Cache aggressively: home→location drive time barely changes. Store a `drive_minutes` matrix per user home. Live traffic later. |
| `sun.ts` | Local calculation (`suncalc` npm package) | Sunrise/sunset | No API needed |

**Rate-limit strategy:** for a request, first filter candidates by straight-line distance (rough drive estimate = miles × 1.4 min), then call routing only for the top ~15. Weather is fetched per location and cached for 1–3 hours.

**Do not scrape** resort websites or trail apps. Only use sources that allow API access. Leave TODOs where a better source is needed.

---

## 8. LLM layer (`src/lib/llm/`)

### 8.1 Rules
- The model name comes from `ANTHROPIC_MODEL` in `.env` (use a fast, cheap model for parsing).
- The LLM is used **only** for (a) parsing the chat request into a `TripRequest`, and (b) writing the plan summary from computed data.
- All LLM output is validated with Zod. On failure: retry once, then fall back to a simple form UI.
- The summary prompt receives the computed plan JSON and must not add facts that aren't in it. Write a test that checks every number in the summary appears in the input JSON.

### 8.2 Intent parser prompt (starting draft, `prompts.ts`)
```
You convert a user's outdoor trip request into JSON matching the TripRequest schema.
Today's date is {today}. The user's home base is {home_label}.
Rules:
- Only use information the user gave. Never guess locations, dates, or limits.
- Resolve relative dates ("Saturday", "this weekend") to ISO dates using today's date.
- If the user doesn't name an activity, include both "ski" and "hike".
- List any field you could not determine in missingFields.
- Output JSON only.
```

### 8.3 Summary prompt (starting draft)
```
Write a 2–3 sentence summary of this outing plan for the user.
Use ONLY the facts in the JSON. Do not add conditions, distances, or times that are not in it.
Lead with the recommendation and score label, then the single biggest reason, then the backup.
Plain, friendly, no hype. No safety guarantees.
JSON: {plan_json}
```

---

## 9. Safety and liability (non-negotiable)

- Never say a route or a line is "safe". Use "conditions look favorable" and show the factors.
- Every hiking plan footer: "Conditions change fast in the mountains. Check official forecasts and turn back if conditions worsen."
- Above-treeline routes in the Presidentials link to the Mount Washington Observatory higher-summits forecast and, in winter, the Mount Washington Avalanche Center.
- **Backcountry skiing is NOT scored in the MVP.** When it's added later, it's an info layer only (snowfall, wind loading, avalanche center link) with no go/no-go score.
- Every road cycling plan footer: "Road conditions and traffic change. Ride to conditions, and check for closures before you go."
- Show the data timestamp on every plan ("Forecast updated 6:04 AM").
- Add a simple Terms/Disclaimer page before any public beta.

---

## 10. UI / screens

Design: clean, mostly black and white with one accent color for score labels. Phone-first layout that widens into a two-column desktop view.

1. **Home**
   - Chat box at the top: "Where should I go Saturday?"
   - "Today's best" card (Milestone 6)
   - Saved trips list: name, date, score badge, trend arrow
2. **Plan view**
   - Activity switch at the top: Ski / Hike / Road cycling
   - Header: location, date, big score badge + label
   - "Why" list: factors sorted by impact, each with a one-line reason
   - Timing strip: Leave by → Arrive → Start → Turnaround → Home
   - Map: home, destination, backup, plus an official map link
   - Backup card with its own score and a "Swap" button
   - Gear checklist (tappable checkboxes)
   - Logistics: parking, passes, food stop
   - Score trend chart (once saved)
   - "Other options" (top 5 alternatives)
3. **Explore**: Leaflet map of every location, with an activity filter (Ski / Hike / Road cycling), color-coded by today's score (computed lazily per viewport).
4. **Settings**: home base, default max drive, units, passes owned.

---

## 11. Built for future revenue (don't build payments yet)

Keep these seams in place so a paid tier can be added later without a rewrite:
- A `plan_tier` field on `users` (`"free" | "pro"`), with feature checks through one `can(user, feature)` helper.
- Likely free features: chat planning, plan view, 1 saved trip.
- Likely pro features: unlimited saved trips with daily re-scoring, smart alerts, calendar integration, multi-day trips.
- Log anonymous usage events (`plan_created`, `plan_saved`, `rescore_viewed`, `backup_swapped`) in an `events` table. This data will show which feature people actually come back for.

---

## 12. Milestones

### Milestone 1: Skeleton + seed data
- Next.js + TypeScript + Tailwind + Drizzle/SQLite project set up.
- Schema from section 5 + migrations.
- Seed files with a **starter set**, at least 15 ski areas and 20 hikes across the Northeast (suggestions below). **Look up and verify coordinates, elevations and stats.** Mark anything unverified with `"verified": false`.
- `scripts/validate-seed.ts` checks that every coordinate falls inside the Northeast bounds (lat 38.8–47.5, lon −80.5 to −66.9) and that required fields exist.
- Explore page: Leaflet map showing all seeded locations with popups, and an activity filter.
- Added 2026-11-26: at least 10 road rides in `rides.json` (one or more routes per ride start), concentrated near the owner's home base plus classic Northeast climbs.
- **Done when:** `npm run dev` shows the map with every location, and the seed validator passes.

**Seed suggestions, ski:** Hunter, Windham, Belleayre, Plattekill, Gore, Whiteface, Mount Snow, Stratton, Okemo, Killington, Sugarbush, Stowe, Jay Peak, Mad River Glen, Bromley, Magic, Loon, Cannon, Bretton Woods, Wildcat, Catamount, Butternut, Jiminy Peak, Mohawk Mountain, Thunder Ridge, Sugarloaf, Sunday River.

**Seed suggestions, hike:** Slide Mountain (Catskills), Giant Ledge/Panther, Overlook Mountain, Kaaterskill Falls, Breakneck Ridge, Bear Mountain (NY), Anthony's Nose, Mount Beacon, Sam's Point (Minnewaska), Ward Pound Ridge Reservation loop, Cascade Mountain (Adirondacks), Mount Marcy, Mount Washington via Tuckerman Ravine, Franconia Ridge loop, Mount Monadnock, Mount Greylock, Bear Mountain (CT), Camel's Hump, Mount Mansfield, Mount Tammany (Delaware Water Gap).

### Milestone 2: Conditions adapters
- `nws.ts`, `openMeteo.ts`, `sun.ts`, `routing.ts` with caching + mock mode.
- A normalized `Conditions` object per location per day (hourly temp, wind, gusts, precip probability/amount, snowfall, cloud cover, plus summit-adjusted values).
- Debug page `/debug/conditions/[slug]` showing the raw and normalized data.
- **Done when:** any seeded location shows a 7-day normalized forecast, and mock mode works with no network.

### Milestone 3: Scoring, timing, gear and backup engines
- Sections 6.1–6.7 implemented, with every weight in `config.ts`.
- Vitest unit tests with hand-built fixtures: a powder day, a rain day, a windy summit day, a short-daylight December hike, a family hike, a frosty-morning ride, a headwind-home ride.
- **Done when:** all tests pass and a test script prints a ranked list for "Saturday, from Waccabuc, 150 min max".

### Milestone 4: Chat → plan (the main feature)
- `parseIntent.ts` + `summarize.ts` with Zod validation and the fallback form.
- `POST /api/plan` runs the full pipeline from section 2, Flow A.
- Home chat box + Plan view (section 10, items 1–2, without the trend chart).
- **Done when:** typing "Big hike Saturday, back by 5" produces a complete plan card with score, reasons, timing, backup, gear and summary.

### Milestone 5: Save + daily re-score
- Save plans; `scripts/rescore.ts` + `/api/rescore`; `plan_score_history`.
- Score trend chart, "what changed" note, "Reconsider" status and the swap-to-backup action.
- Simple single-user setup first; add basic auth (e.g. email magic link) at the end of this milestone, before beta testers.
- **Done when:** a saved plan shows at least two score points over two days, with a change note.

### Milestone 6: "Today's best" card + PWA
- The home card from Flow C.
- PWA manifest, icons, offline shell; installable on iPhone.
- **Done when:** the app can be added to the home screen and opens to today's best.

### Milestone 7: Smart alerts
- Alert rules (unusual snowfall, rare perfect hiking window), with the per-user weekly cap.
- Start with email (e.g. Resend) or web push. Store alert history.

### Milestone 8: Northeast-local depth (the edge)
- Official park map overlays: reuse the georeferenced overlay work from the hiking platform (Slide Mountain Wilderness, Ward Pound Ridge first).
- Seasonal rules per agency (mud season, closures).
- Food stops dataset growth.

### Later / parking lot
- Ride GPX tracks (replace `outbound_heading_deg` with true per-segment wind analysis)
- Mountain biking / gravel
- Backcountry ski info layer (no score; see section 9)
- Calendar integration (Google/Apple): suggest trips in free blocks
- Group planning
- Multi-day trips + lodging
- Affiliate links (gear, lift tickets), only if they don't bias recommendations
- Native app wrapper

---

## 13. Environment variables (`.env.example`)
```
ANTHROPIC_API_KEY=
ANTHROPIC_MODEL=
NWS_USER_AGENT="outing-planner (your-email@example.com)"
ORS_API_KEY=
USE_MOCK_DATA=true
DATABASE_URL=file:./dev.db
DEFAULT_HOME_LABEL="Waccabuc, NY"
DEFAULT_HOME_LAT=
DEFAULT_HOME_LON=
TZ=America/New_York
```

---

## 14. Quality bar
- TypeScript strict mode. No `any` in the engine.
- Engine functions are pure (data in → result out), with no API calls inside them, so they're easy to test and tune.
- Every score shown in the UI can be traced to its factors.
- All times are displayed in America/New_York and stored in UTC.
- README explains how to run the app, seed it, run tests and run the re-score job.

---

## 15. Open decisions (owner to fill in)
- [ ] Product name and branding (TPK Labs product or its own brand)
- [ ] First beta testers (who and how many)
- [ ] First trip type to perfect end-to-end (e.g. "Saturday ski day from Westchester")
- [ ] Hosting (Vercel + Neon Postgres is the default assumption)
- [ ] Revenue model (see section 11)
- [ ] Routing provider for production (cost vs traffic accuracy)

---

## Progress log
_Claude Code: append an entry after each milestone (date, what was built, open VERIFY items, known issues)._

### 2026-11-26 — Milestone 1: skeleton + seed data

**Built**
- Next.js 16.4 (App Router, Cache Components on) + TypeScript strict + Tailwind 4 + Drizzle ORM on SQLite (`@libsql/client`). Node 26 LTS installed to `~/.local/node`.
- Project lives in `~/Open-Metro` (folder renamed to drop a trailing space). npm package name: `outing-planner`.
- Schema (`src/lib/db/schema.ts`) for all section 5 tables plus `events`; migration `drizzle/0000_init.sql`.
- Seed: 27 ski areas, 20 trailheads (20 routes), 3 starter food stops. `npm run db:seed` also creates the single local user (Waccabuc home).
- `scripts/validate-seed.ts` (Zod): Northeast bounds, required fields, unique slugs, summit > base, vertical ≈ summit − base, food-stop slugs. Passes with 0 errors and 39 "unverified" warnings.
- `/explore`: Leaflet map, blue = ski area, green = trailhead, popups with stats and links. `GET /api/locations`.

**Owner decisions (2026-11-26)**
- `hike_details` is **many routes per trailhead** (`location_id` foreign key), replacing the "1:1" wording in section 5. The seed has one route per trailhead for now.
- Added now: `users.plan_tier`, `users.passes`, the `events` table, and `locations.verified`.
- Seed all 27 suggested ski areas and all 20 hikes.

**How the data was checked**
- Ski stats (base, summit, vertical, trails, lifts, snowmaking) come from Wikipedia infoboxes, fetched 2026-11-26. Coordinates come from Wikipedia or OpenStreetMap, or are flagged as estimated. 9 of 27 ski areas are fully verified.
- Hike summit elevations come from Wikipedia. Trailhead coordinates come from OpenStreetMap where it had a match (15 of 20).
- **No hike route distance or elevation gain is verified yet.** They are typical published figures from memory, so all 20 hikes are `verified: false`.

**Open VERIFY items**
- Every route's distance and gain (check against official agency pages or maps).
- Pass affiliations (Epic, Ikon, Indy) for 2026–27. They change every season, and Jay Peak, Mad River Glen, Cannon and Bretton Woods are left empty.
- Estimated coordinates: Hunter, Whiteface (base), Loon (base), Wildcat, Sugarloaf, Catamount, Breakneck, Sam's Point, Ward Pound Ridge, Cascade, Bear Mtn CT.
- Catamount: no source found for any stat.
- Breakneck Ridge: current status during Hudson Highlands Fjord Trail construction.
- Cascade: whether the trailhead has moved to Mt. Van Hoevenberg.
- Mount Mansfield: whether the Route 108 trailhead is behind the winter road gate.
- Stowe: Wikipedia's vertical (2,360) doesn't match its summit − base (2,160).
- Waccabuc home coordinates (41.2987, −73.6012) are approximate.
- Mud-season dates by state (section 6.3). Food stop coordinates are approximate.

**Known issues**
- Typical lift hours are defaults (mostly 9–16); not checked per resort.
- `official_map_url` is empty for every location (Milestone 8 work).

### 2026-11-26 — Milestone 1 addendum: road cycling moved into launch scope

**Owner decision:** the app covers three activities at launch (Ski, Hike, Road cycling), and the user can switch between them. The spec was updated first: sections 1, 2, 4, 5 (`ride_details`, `ride_start`, `"ride"`), 6.3b (ride score), 6.4, 6.6, 6.7, 7, 9, 10 and 12.

**Built**
- Schema: `locations.type` adds `ride_start`, a new `ride_details` table (many routes per start), and `plans.activity` adds `ride`. Migration `drizzle/0001_rides.sql`.
- `data/seed/rides.json`: 12 ride starts and 15 routes, concentrated near Waccabuc (Katonah reservoirs, North County Trailway, 9W from Fort Lee, Nyack to Bear Mountain, Walkway Over the Hudson) plus classic climbs (Greylock, Kancamagus, Whiteface Memorial Highway, App Gap) and a few easy rides (Lake Waramaug, Burlington Island Line, Ashokan).
- Validator and seeder handle rides. The validator also checks that a route's high point isn't below its start and that climbing is consistent with it.
- `/explore`: orange pins for ride starts, and a Ski / Hike / Road cycling switch that filters the map, with a count for each activity.

**Open VERIFY items (rides)**
- All 12 ride starts are `verified: false`. Start coordinates come from OpenStreetMap, except Ashokan, which is estimated. Some are village centroids (Nyack, Wilmington, Waitsfield, Millwood), not a specific parking lot.
- Every ride's distance, climbing and `outbound_heading_deg` are from memory. Replace them with GPX-derived values.
- Seasonal road rules: Perkins Drive, the Greylock summit roads, and Whiteface Memorial Highway dates and cyclist rules. Also Walkway hours, the Island Line bike ferry season, and the Lincoln Woods parking pass.
- Start elevations are approximate.

### 2026-11-30 — Milestone 2: conditions adapters

**Built**
- `src/lib/cache.ts`: read-through cache on `conditions_cache`. Keys are source + lat/lon (2 decimals) + extra. TTLs live in `config.ts` (NWS points 30 days, NWS hourly 1 h, alerts 30 min, Open-Meteo 2 h, routing 30 days).
- Adapters in `src/lib/sources/`, each with Zod-validated responses and a mock mode:
  - `openMeteo.ts`: hourly temp, feels-like, precipitation (probability, amount, rain, snow), cloud, visibility, weather code, 10 m wind, gusts and direction, and 850 hPa wind. Covers 3 days back and 7 ahead at the location's elevation.
  - `nws.ts`: points lookup → hourly forecast, plus active alerts. Requires `NWS_USER_AGENT`. A failure degrades to a warning instead of breaking the page.
  - `sun.ts`: sunrise and sunset with `suncalc`, offline.
  - `routing.ts`: OpenRouteService drive time when `ORS_API_KEY` is set; otherwise a straight-line estimate (miles × 1.4 min, from section 7).
  - `mock.ts`: a deterministic generator that returns data in the real APIs' shapes, so mock and live run the same normalizer.
- `src/lib/conditions/`: `normalize.ts` (pure) turns the raw data into `LocationConditions` → 7 `DayConditions`, each with hourly values plus summit-adjusted temperature, wind, gust and wind chill, and a daily summary (min/max temperature, gusts, precipitation, snow, snow in the last 72 h up to 8 AM, hours since rain, cloud). `index.ts` does the fetching. The summit / high point is the location summit, else the highest route point (hikes and rides).
- Debug pages: `/debug/conditions` and `/debug/conditions/[slug]`, with the summary, hourly tables, raw JSON, sources with fetch times, alerts, and drive time from home. Map popups link to them.
- Scripts: `npm run conditions:check` (all locations; `--live` / `--mock`; in mock mode any `fetch` call fails the run) and `npm run cache:clear`.

**Done-when check**
- Mock mode: all 59 locations have a 7-day normalized forecast with no network.
- Live mode: tested on Mount Washington, Hunter and Katonah. Open-Meteo and NWS both worked; the test used a generic NWS User-Agent with no email.
- ORS is not tested live because there's no key yet.

**`snow.ts`:** not created. Section 7 says to start with forecast snowfall; that comes from Open-Meteo's `snowfall`, with past days for the 72 h total. NOHRSC observed snow stays a TODO.

**Open VERIFY items**
- Summit wind method: base wind blended toward 850 hPa by elevation, with the summit gust ratio capped at 1.35 (`config.ts`). Calibrate against Mount Washington Observatory and Whiteface summit observations. The first live run showed 83 mph gusts at Hunter before the cap was added.
- Open-Meteo free tier is non-commercial (section 7).
- NWS User-Agent: set `NWS_USER_AGENT` in `.env` to an app name plus your contact email before using live mode regularly.
- Straight-line drive estimates run short in the mountains (Waccabuc → Slide Mountain shows 91 min; the real drive is about 2 h). Get a free ORS key before Milestone 3's ranked list.
- Mock data is synthetic: its snow totals run high and it should never be shown as a forecast. The debug page labels it.

### 2026-11-30 — Milestones 3–6 (one session, at the owner's request)

**Milestone 3: engine.** `src/lib/engine/`: ski, hike and ride scores (6.2, 6.3, 6.3b), timing (6.4), backup (6.5), gear and logistics (6.6), planner and verdict (6.7). It's pure: no I/O. `planService.ts` loads candidates. `npm run rank` prints the ranked list for Saturday from Waccabuc. There are 44 engine tests, covering powder day, rain day, freezing rain, windy summit, short-daylight December, family hike, frosty-morning ride, headwind home, timing math, gear rules, backup and planner.
- Changes from the spec, all in `config.ts`: a new ski "Mountain size" factor (weight 10), a direct rain penalty, night-ski areas defaulting to a daytime plan, the headlamp rule using the planned finish instead of the turnaround, and difficulty mismatch penalties raised to 12 / 22 after "big hike" kept picking a moderate loop.

**Milestone 4: chat → plan.** `src/lib/llm/`: Claude (`ANTHROPIC_MODEL`, default `claude-opus-5-5` at low effort, with server-side refusal fallbacks) parses requests through a Zod structured output. It retries once, then falls back to `rulesParser.ts`, which is also used when no key is set. Summaries are checked so every number appears in the input facts, with a template fallback; tests are in `tests/llm.test.ts`. `POST /api/plan`, the home chat box plus fallback form, and `/plan/[id]` with the Ski / Hike / Road cycling switch, timing strip, "why" list, backup and swap, map, gear checklist, logistics and other options.

**Milestone 5: save + re-score.** Save the shown activity; `plan_score_history`; `rescore.ts` (`npm run rescore`, `--watch` for 6 AM / 6 PM ET) and `/api/rescore` (Vercel Cron, protected by `CRON_SECRET`); change notes ("80 → 76: …"); Reconsider status; swap to backup; score trend chart; `can()` feature seam and `events` logging.
- Auth: a shared beta password (`APP_PASSWORD`, checked in `src/proxy.ts`) instead of email magic links, which need an email service account. Also added the `/about` disclaimer page (section 9).

**Milestone 6: Today's best + PWA.** Home card with the best of each activity today and the best weekend pick, one tap to a full plan. Manifest, icons (generated by `scripts/make-icons.mjs`), service worker with an offline page.

**Open items**
- No Anthropic API key is configured yet, so the LLM path is type-checked but untested live; the rule-based parser handles every request until a key is added.
- Vercel Hobby cron runs once a day (11:00 UTC); the evening re-score needs Pro or an outside scheduler.
- Magic-link login (M5) waits for an email provider; Milestone 7 alerts need one too.
- Engine weights are first guesses, tested only on fixtures and mock data. Tune them against real forecasts.

### 2026-12-02 — Static site on GitHub Pages (owner decision: no sign-ups)

**Changed** (see section 3a):
- Removed the server, database (Drizzle/SQLite/Turso), API routes, password gate, Vercel config, the Anthropic SDK and the NWS adapter.
- The catalog is built from the seed JSON (`src/lib/data/catalog.ts`). Weather comes from Open-Meteo in the browser: all 59 locations in 3 batched requests, about 3 s on a cold cache, cached 2 h in `localStorage`.
- Plans, history, events and settings live in `localStorage` (`src/lib/plan/store.ts`, `src/lib/settings.ts`). Saved plans are re-scored on app open when the last score is older than 3 h.
- Drive time is an estimate (`DRIVE_ESTIMATE` in `config.ts`): Waccabuc → Hunter comes out at 124 min.
- New pages: `/settings` (home base, "use my location", max drive, passes, mock mode). The plan page is `/plan/?id=…` and debug is `/debug/?slug=…`, because static export can't pre-build per-plan routes.
- `.github/workflows/pages.yml` validates the seed, runs the tests, builds with the `/outing-planner` base path and publishes on every push to `main`.
- Plans link to the NWS point forecast.

**Verified:** 52 tests pass. A static build served under `/outing-planner/` worked in the browser with live data: today's best, chat → follow-up question → plan, save, and the saved trip still on the home page after a reload; the map shows 59 places; the debug page works. `conditions:check` passes live for all 59.

**Not verified:** service worker / offline mode and "Add to Home Screen". The in-app browser used for testing refuses service workers, so they need a check on a real phone.

**Lost vs. the server version:** Claude parsing and summaries, the scheduled evening re-score, cross-device sync, and a private beta behind a password.

### 2026-12-02 — Search fix, live location, more places (owner feedback)

**The search box "doesn't do anything" on the phone.** Reproduced at phone size on the live site. Typing a place name ("Mount Washington") cleared the box and showed a small "Which day?" prompt, and the place itself was ignored.
- Fixed: no follow-up question. A missing day means the best day in the coming week, with a note.
- Place search: suggestions as you type, matching place and route names; tapping one plans it. Names in sentences are picked up (`src/lib/data/placeSearch.ts`), and named places are planned whatever the drive limit. `TripRequest.places` (slugs) was added.
- The box keeps your text, shows a spinner, and closes the phone keyboard on submit.

**Live location:** `src/lib/location.ts`, the `StartSwitch` component, and the map's "Locate me" control. Plans and Today's best start from the phone's position when "My location" is on. The position is refreshed on open, and Today's best reloads after a move of more than about 2 miles.

**More places:** 29 new trailheads (32 routes) and 15 new road rides. Adirondak Loj now also has Algonquin Peak, Minnewaska has two routes, and Crawford Notch has Willard and Pierce. The catalog is now 103 locations: 27 ski areas, 49 trailheads (52 routes) and 27 ride starts (30 routes). `conditions:check` passes live for all 103.
- All new entries are `verified: false`. Only Welch-Dickey, Ascutney (Windsor Trail lot) and Tumbledown (Loop Trail lot) were matched to OpenStreetMap parking lots, because the Overpass API kept returning 502 errors. Several starts are town or park centroids, and the rest are estimates. Route distance, gain and heading are typical published figures from memory.
- Specific checks: Storm King access (ordnance closures), Ravine Lodge Rd and Lincoln Gap winter closures, the Hurricane Mountain 9N trailhead coordinates, and Mohonk / Monument Mountain fees.
- **Drive estimate fix:** the single-speed formula said 394 min to Mount Washington, against a real drive of about 5 h. It now uses two speeds (`DRIVE_ESTIMATE`). From Waccabuc: Bear Mountain 46 min, Hunter 113 min, Killington 224 min, Mount Washington 306 min, Sugarloaf 389 min, all close to typical drive times. Plans that leave before 5 AM now suggest staying nearby the night before.

### 2026-12-02 — "Starting from" box
- Owner asked for a box where you type a town or ZIP code instead of the Home / My location switch. `LocationBox` sits on the home page and in Settings: suggestions appear 300 ms after you stop typing, picking one saves it as the start, and Today's best reloads.
- The 📍 button fills in the GPS position. `src/lib/sources/geocode.ts` uses Open-Meteo geocoding, filtered to NY/NJ/CT/MA/RI/VT/NH/ME/PA towns.
- Checked at phone size: "05401" → Burlington, VT, after which Today's best showed Mount Abraham, the Burlington Waterfront ride, Stowe and Camel's Hump. A new area takes about 8–10 s on a cold weather cache.

### 2026-12-02 — Up to 100 hikes per search; 98 more trailheads
- `CANDIDATES_PER_ACTIVITY` in `config.ts` sets how many places a search scores: hike 100, ski 30, ride 30 (it was 30 each). Closest first, within the drive limit.
- Added 98 trailheads and 6 extra routes at existing trailheads (Sunfish Pond, Bonticou Crag, Mount Jo, Mount Jackson, Lonesome Lake, Table Rock). The catalog is now 147 trailheads / 156 routes, with 83 hikes within 150 min of Waccabuc and 102 within 4 h.
  - Summits were checked against OpenStreetMap peak elevations: 54 now use the OSM value, where it was within 150 ft of mine. Every estimated trailhead is 0–5 km from its OSM summit.
  - Mount Hunger (OSM matched another peak) and Rooster Comb (OSM 2,592 vs 2,788) keep my figures and are flagged. Trailhead coordinates and route figures are unverified estimates.
- **Weather speed and limits:**
  - Requests now ask for exactly 10 variables, because Open-Meteo counts more than 10 as extra calls. Feels-like (wind chill), total precipitation (rain + snow ÷ 10, VERIFY), fog (weather codes 45/48) and the 850 hPa height (1,460 m) are derived instead.
  - Batches are bigger (40 locations) and run 3 at a time. A failed batch is retried once, then left out of the plan instead of failing it.
  - Results: all 201 locations load in about 8 s (was 32 s), a 100-hike search on an empty cache takes about 7 s, and the phone cache is 11.4 KB per location (was 18.7 KB).
  - While testing I hit the free 600-requests-a-minute limit, which led to these changes. Normal use is well below it.

### 2026-12-02 — More Vermont and New Hampshire
- **Hikes: 35 new trailheads and 2 extra routes.** Mount Madison at Appalachia, and Mount Avalon at Crawford Notch.
  - Vermont: Mount Ellen, Mount Philo, Elmore, Mount Hor, Owl's Head, Burke, Jay Peak, Sunset Ridge, White Rocks, Bromley, Mount Olga, Putney, Great Cliff of Mount Horrid, Rattlesnake Point, Texas Falls, Quechee Gorge.
  - New Hampshire: Ammonoosuc Ravine, Appalachia (Adams, Madison), Edmands Path, Garfield, Black Cap, Diana's Baths, Kearsarge North, Morgan–Percival, West Rattlesnake, Sunapee, Cube, Smarts, North Percy, Starr King, Table Rock (Dixville), Artist's Bluff, Hedgehog, Sabbaday Falls, Boulder Loop.
  - 18 summits use OpenStreetMap elevations. Mount Ellen, Mount Adams and Mount Garfield keep the official 4,000-footer list values. Trailheads are 0–6 km from their OSM summits.
- **Rides: 17 new starts and 1 extra route** (Smugglers' Notch climb from Stowe).
  - Vermont: Rochester (Brandon and Middlebury gaps), Woodstock, Manchester, Brattleboro, Middlebury, Craftsbury, Lake Willoughby, Bennington.
  - New Hampshire: Bartlett (Bear Notch), North Conway, Hanover, New London (Sunapee), Holderness (Squam), Wolfeboro, Peterborough, Portsmouth, Jackson.
  - 15 starts are within 2 km of the OpenStreetMap town.
- **Totals:** 182 trailheads / 193 routes, 44 ride starts / 48 routes, 253 locations in all. The live check passes for all of them in about 9 s.
- "Mount Washington" now finds both Tuckerman and Ammonoosuc; the tests were updated.
- All new entries are unverified: route figures are from memory, and the Wolfeboro and Westmore starts are estimates.

### 2026-12-02 — Seasonal closures
- Owner asked for this after Bear Notch scored "Good" in December. The `closures` field on hike and ride routes (seed schema, catalog, engine `Closure` type) is applied in `commonAdjustments` (closed → hard stop) and in hike timing (extra miles → longer hike and a warning).
- `scripts/closures-2026-12.mjs` added closures to 25 places:
  - Closed: Bear Notch Road, Smugglers' Notch (Route 108) for both the ride and Sterling Pond, Lincoln Gap, Kelley Stand Road, Tripoli Road, Nash Stream Road, Byron Notch Road, Buttermilk Falls road (NJ), Indian Ladder Trail, Borestone, Great Cliff peregrine closure (Mar 15–Aug 1), Acadia Park Loop Road (Beehive, Cadillac North Ridge), Greylock summit roads, and the Whiteface Memorial Highway.
  - Extra miles: Zealand Road (Zealand Falls, Hale, +5), Ravine Lodge Road (+3), Gale River Loop Road (+2.4), Sawyer River Road (+4), Mount Clinton Road (+4.6), Mount Philo (+1.4), Owl's Head (+2), Underhill (+2).
- Checked for Dec 5: Bear Notch → NO-GO with the reason; Zealand Falls → 75 with "+5 miles"; Mount Abraham → NO-GO. 62 tests pass, including 4 new closure tests.
- VERIFY: every closure date. Not covered yet: Breakneck Ridge (Fjord Trail work), Storm King (ordnance closures), Perkins Drive, and Henry Hudson Drive (River Road).
