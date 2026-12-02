// Drive time estimate (spec 3a: no routing API, so no key or account).
// Slower for the first miles, highway speed after that. Tunable in config.ts (DRIVE_ESTIMATE).
import { DRIVE_ESTIMATE } from "../config";
import { milesBetween } from "./mock";

export type LatLon = { lat: number; lon: number };
export type DriveTime = { minutes: number; miles: number; method: "estimate" };

export function getDriveTime(from: LatLon, to: LatLon): DriveTime {
  const e = DRIVE_ESTIMATE;
  const roadMiles = milesBetween(from, to) * e.roadFactor;
  const local = Math.min(roadMiles, e.localMiles);
  const highway = roadMiles - local;
  return {
    minutes: Math.round(e.overheadMin + (local / e.localMph) * 60 + (highway / e.highwayMph) * 60),
    miles: Math.round(roadMiles),
    method: "estimate",
  };
}
