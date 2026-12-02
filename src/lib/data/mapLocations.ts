// Location data for the Explore map, from the catalog (no database, no network).
import type { LocationType } from "../activities";
import { LOCATIONS } from "./catalog";

export type MapLocation = {
  id: number;
  slug: string;
  name: string;
  type: LocationType;
  state: string;
  region: string;
  lat: number;
  lon: number;
  elevationBaseFt: number | null;
  elevationSummitFt: number | null;
  managingAgency: string | null;
  officialMapUrl: string | null;
  websiteUrl: string | null;
  verified: boolean;
  tags: string[];
  ski: { verticalFt: number | null; trailCount: number | null; liftCount: number | null; passAffiliations: string[] } | null;
  routes: { routeName: string; distanceMi: number; elevationGainFt: number; difficulty: string; exposure: string | null; surface: string | null; routeType: string }[];
};

export function getMapLocations(): MapLocation[] {
  return LOCATIONS.filter((l) => l.isActive)
    .map((l) => ({
      id: l.id,
      slug: l.slug,
      name: l.name,
      type: l.type,
      state: l.state,
      region: l.region,
      lat: l.lat,
      lon: l.lon,
      elevationBaseFt: l.elevationBaseFt,
      elevationSummitFt: l.elevationSummitFt,
      managingAgency: l.managingAgency,
      officialMapUrl: l.officialMapUrl,
      websiteUrl: l.websiteUrl,
      verified: l.verified,
      tags: l.tags,
      ski: l.skiStats && l.ski ? { ...l.skiStats, passAffiliations: l.ski.passAffiliations } : null,
      routes: [
        ...l.hikeRoutes.map((r) => ({ routeName: r.routeName, distanceMi: r.distanceMi, elevationGainFt: r.elevationGainFt, difficulty: r.difficulty, exposure: r.exposure, surface: null, routeType: r.routeType })),
        ...l.rideRoutes.map((r) => ({ routeName: r.routeName, distanceMi: r.distanceMi, elevationGainFt: r.elevationGainFt, difficulty: r.difficulty, exposure: null, surface: r.surface, routeType: r.routeType })),
      ],
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
