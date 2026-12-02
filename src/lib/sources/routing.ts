// Drive time estimate (spec 3a: no routing API, so no key or account).
// minutes = overhead + straight-line miles × road factor ÷ average speed. Tunable in config.ts.
import { DRIVE_ESTIMATE } from "../config";
import { milesBetween } from "./mock";

export type LatLon = { lat: number; lon: number };
export type DriveTime = { minutes: number; miles: number; method: "estimate" };

export function getDriveTime(from: LatLon, to: LatLon): DriveTime {
  const roadMiles = milesBetween(from, to) * DRIVE_ESTIMATE.roadFactor;
  return {
    minutes: Math.round(DRIVE_ESTIMATE.overheadMin + (roadMiles / DRIVE_ESTIMATE.avgMph) * 60),
    miles: Math.round(roadMiles),
    method: "estimate",
  };
}
