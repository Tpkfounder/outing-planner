// Place search for the home search box: "Mount Washington", "mt mansfield", "hunter", "bear mtn".
import { activityForType } from "../activities";
import { LOCATIONS, type CatalogLocation } from "./catalog";

/** Lowercase, "mt"/"mt." → "mount", "mtn" → "mountain", no punctuation. */
export function normalize(s: string): string {
  return ` ${s.toLowerCase()} `
    .replace(/[''’`]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/ mt /g, " mount ")
    .replace(/ mtn /g, " mountain ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Names a place goes by: full name, the part before "(" or " via ", and that without "mountain". */
function aliases(l: CatalogLocation): string[] {
  const full = normalize(l.name);
  const core = normalize(l.name.split(/\(| via | & /)[0]);
  const out = new Set([full, core]);
  const short = core.replace(/ mountain$/, "");
  if (short !== core && short.length >= 5) out.add(short);
  // Route names count too ("Algonquin Peak via …", "Gertrude's Nose loop", "Mount Pierce via …").
  for (const r of [...l.hikeRoutes, ...l.rideRoutes]) {
    const rc = normalize(r.routeName.split(/ via | to | from |\(/)[0]).replace(/ (loop|trail)$/, "");
    if (rc.length >= 6) out.add(rc);
  }
  return [...out].filter((a) => a.length >= 4);
}

const INDEX = LOCATIONS.filter((l) => l.isActive).map((l) => ({ l, names: aliases(l) }));

export type PlaceHit = { slug: string; name: string; region: string; state: string; activity: string };
const hit = (l: CatalogLocation): PlaceHit => ({ slug: l.slug, name: l.name, region: l.region, state: l.state, activity: activityForType(l.type).label });

/** Typeahead: places whose name contains what's typed (at least 2 letters). */
export function suggestPlaces(query: string, limit = 6): PlaceHit[] {
  const q = normalize(query);
  if (q.length < 2) return [];
  const starts = INDEX.filter((x) => x.names.some((n) => n.startsWith(q) || n.includes(` ${q}`)));
  const contains = INDEX.filter((x) => !starts.includes(x) && x.names.some((n) => n.includes(q)));
  return [...starts, ...contains].slice(0, limit).map((x) => hit(x.l));
}

/** Places named anywhere in a sentence ("big hike at mount washington saturday"). */
export function placesInText(text: string): CatalogLocation[] {
  const t = ` ${normalize(text)} `;
  return INDEX.filter((x) => x.names.some((n) => t.includes(` ${n} `))).map((x) => x.l);
}
