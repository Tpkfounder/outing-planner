// Live location (owner request 2026-12-02): plan from where you are. The position comes from
// the phone's GPS with your permission and is stored only on this device.
import { getSettings, saveSettings } from "./settings";
import { readJson, writeJson } from "./storage";

export type Position = { lat: number; lon: number; accuracyM: number; at: string };
export type StartPoint = { label: string; lat: number; lon: number; source: "home" | "here" };

const KEY = "op:here";
/** A saved position older than this isn't used as the start (you've probably moved). */
const MAX_AGE_MS = 6 * 60 * 60 * 1000;

export const lastPosition = (): Position | null => readJson<Position | null>(KEY, null);

export function freshPosition(): Position | null {
  const p = lastPosition();
  return p && Date.now() - new Date(p.at).getTime() < MAX_AGE_MS ? p : null;
}

/** Ask the browser for the current position (prompts for permission the first time). */
export function locateMe(): Promise<Position> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return reject(new Error("This browser can't share its location."));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p: Position = { lat: pos.coords.latitude, lon: pos.coords.longitude, accuracyM: pos.coords.accuracy, at: new Date().toISOString() };
        writeJson(KEY, p);
        resolve(p);
      },
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Location is blocked. On iPhone: Settings → Privacy & Security → Location Services → Safari Websites → While Using."
              : "Couldn't get your location. Try again outdoors or with Wi-Fi on.",
          ),
        ),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 5 * 60_000 },
    );
  });
}

export function setStartMode(mode: "home" | "here"): void {
  saveSettings({ ...getSettings(), startMode: mode });
}

/** Where plans start: your location (if chosen and recent) or your home base. */
export function getStartPoint(): StartPoint {
  const s = getSettings();
  const here = s.startMode === "here" ? freshPosition() : null;
  if (here) return { label: "your location", lat: here.lat, lon: here.lon, source: "here" };
  return { label: s.homeLabel, lat: s.homeLat, lon: s.homeLon, source: "home" };
}
