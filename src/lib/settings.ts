// User settings (spec section 10, item 4), stored on the device.
import { DEFAULT_HOME, DEFAULT_MAX_DRIVE_MINUTES } from "./config";
import { readJson, writeJson } from "./storage";

export type Settings = {
  homeLabel: string;
  homeLat: number;
  homeLon: number;
  maxDriveMinutes: number;
  passes: string[];
  /** Plan from home, or from the phone's current location. */
  startMode: "home" | "here";
};

const KEY = "op:settings";

export const DEFAULT_SETTINGS: Settings = {
  homeLabel: DEFAULT_HOME.label,
  homeLat: DEFAULT_HOME.lat,
  homeLon: DEFAULT_HOME.lon,
  maxDriveMinutes: DEFAULT_MAX_DRIVE_MINUTES,
  passes: [],
  startMode: "home",
};

export function getSettings(): Settings {
  return { ...DEFAULT_SETTINGS, ...readJson<Partial<Settings>>(KEY, {}) };
}

export function saveSettings(s: Settings): void {
  writeJson(KEY, s);
}

export function setMockMode(on: boolean): void {
  const ls = typeof window !== "undefined" ? window.localStorage : null;
  if (on) ls?.setItem("op:mock", "1");
  else ls?.removeItem("op:mock");
}
