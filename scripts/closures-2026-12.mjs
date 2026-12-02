// One-off: adds seasonal closures (2026-12-02) to seed routes. Dates are approximate — VERIFY
// each against the managing agency before relying on it. Safe to re-run (replaces closures).
import fs from "node:fs";

const W = { from: "11-15", to: "05-15" }; // typical White Mountains / Green Mountains gate season
const C = (what, extra, win = W) => ({ ...win, what, effect: extra ? "extra_miles" : "closed", ...(extra ? { extra_miles: extra } : {}) });

const HIKES = {
  "zealand-falls": C("Zealand Road gate", 5),
  "mount-hale": C("Zealand Road gate", 5),
  moosilauke: C("Ravine Lodge Road, not plowed", 3, { from: "11-01", to: "05-15" }),
  "mount-abraham": C("Lincoln Gap Road over the gap, not plowed"),
  "sterling-pond": C("Route 108 through Smugglers' Notch"),
  "stratton-fire-tower": C("Kelley Stand Road, not plowed", 0, { from: "12-01", to: "04-30" }),
  "mount-osceola": C("Tripoli Road, gated"),
  "mount-garfield": C("Gale River Loop Road gate", 2.4),
  "mount-carrigain": C("Sawyer River Road gate", 4),
  "edmands-path": C("Mount Clinton Road gate", 4.6),
  "north-percy-peak": C("Nash Stream Road, not plowed"),
  "tumbledown-mountain": C("Byron Notch Road, not plowed", 0, { from: "12-01", to: "04-30" }),
  "buttermilk-falls-nj": C("Mountain Road to the falls, not plowed", 0, { from: "12-01", to: "03-31" }),
  "mount-philo": C("Mount Philo park road, closed to cars", 1.4, { from: "11-01", to: "05-15" }),
  "owls-head-groton": C("Owl's Head road, closed to cars", 2, { from: "11-01", to: "05-15" }),
  "sunset-ridge-mansfield": C("Underhill State Park road, closed to cars", 2, { from: "11-01", to: "05-15" }),
  "thacher-indian-ladder": C("Indian Ladder Trail", 0, { from: "11-15", to: "04-15" }),
  "borestone-mountain": C("Borestone Mountain sanctuary trails", 0, { from: "11-01", to: "05-15" }),
  "great-cliff-horrid": C("Great Cliff overlook, peregrine nesting", 0, { from: "03-15", to: "08-01" }),
  "beehive-acadia": C("Acadia Park Loop Road", 0, { from: "12-01", to: "04-14" }),
  "cadillac-north-ridge": C("Acadia Park Loop Road", 0, { from: "12-01", to: "04-14" }),
};
// Rides: [start slug, route name or null for all routes, closure]
const RIDES = [
  ["bartlett-nh", null, C("Bear Notch Road")],
  ["stowe-recreation-path", "Smugglers' Notch climb", C("Route 108 through Smugglers' Notch")],
  ["greylock", null, C("Mount Greylock summit roads", 0, { from: "11-01", to: "05-20" })],
  ["wilmington", null, C("Whiteface Veterans Memorial Highway", 0, { from: "10-15", to: "05-25" })],
];

const root = process.argv[2] ?? ".";
const hp = `${root}/data/seed/hikes.json`, rp = `${root}/data/seed/rides.json`;
const hikes = JSON.parse(fs.readFileSync(hp, "utf8"));
const rides = JSON.parse(fs.readFileSync(rp, "utf8"));
let n = 0;
for (const h of hikes) {
  const c = HIKES[h.slug];
  if (!c) continue;
  for (const r of h.routes) r.closures = [c];
  if (!h.verify.includes("closure dates")) h.verify.push("closure dates");
  n++;
}
for (const [slug, routeName, c] of RIDES) {
  const s = rides.find((x) => x.slug === slug);
  if (!s) throw new Error(`unknown ride start ${slug}`);
  for (const r of s.routes) if (!routeName || r.route_name === routeName) r.closures = [c];
  if (!s.verify.includes("closure dates")) s.verify.push("closure dates");
  n++;
}
const missing = Object.keys(HIKES).filter((k) => !hikes.some((h) => h.slug === k));
if (missing.length) throw new Error(`unknown hikes: ${missing.join(", ")}`);
fs.writeFileSync(hp, JSON.stringify(hikes, null, 2) + "\n");
fs.writeFileSync(rp, JSON.stringify(rides, null, 2) + "\n");
console.log(`closures added to ${n} places`);
