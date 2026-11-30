// Backup engine (spec 6.5). Pure.
import { BACKUP } from "../config";
import { fmtDay } from "../format";
import { milesBetween } from "../sources/mock";
import type { Backup, ScoredOption } from "./types";

/**
 * 1. Same day, different location, ideally a different weather zone (> 25 mi away or another
 *    region), within the drive limit, scoring ≥ 50.
 * 2. Same location on the best other day, if the request's dates allow it.
 * 3. Otherwise say so plainly.
 */
export function chooseBackup(best: ScoredOption, ranked: ScoredOption[]): Backup {
  const loc = best.candidate.location;
  const sameDay = ranked.filter((o) => o.date === best.date && o.candidate.location.id !== loc.id && o.result.score >= BACKUP.minScore);
  const otherZone = sameDay.find(
    (o) => o.candidate.location.region !== loc.region || milesBetween(o.candidate.location, loc) > BACKUP.differentZoneMiles,
  );
  const alt = otherZone ?? sameDay[0];
  if (alt) {
    const miles = Math.round(milesBetween(alt.candidate.location, loc));
    return {
      type: "alt_location",
      option: alt,
      reason: otherZone ? `${miles} mi away${alt.candidate.location.region !== loc.region ? `, ${alt.candidate.location.region}` : ""}` : "Nearby alternative",
    };
  }

  const otherDay = ranked
    .filter((o) => o.candidate.location.id === loc.id && o.date !== best.date && o.result.score >= BACKUP.minScore)
    .sort((a, b) => b.result.score - a.result.score)[0];
  if (otherDay) return { type: "alt_day", option: otherDay, reason: `Same place, ${fmtDay(otherDay.date)}` };

  return { type: "none", reason: "No good backup in this window. Consider postponing." };
}
