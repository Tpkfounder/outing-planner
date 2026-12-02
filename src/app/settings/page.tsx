"use client";
// Settings (spec section 10, item 4): home base, default max drive, passes, mock mode.
// Stored on this device.
import Link from "next/link";
import { useState } from "react";
import { isMockMode } from "@/lib/config";
import { getSettings, saveSettings, setMockMode, type Settings } from "@/lib/settings";
import { clearPrefix } from "@/lib/storage";
import { useHydrated } from "@/lib/useHydrated";
import LocationBox from "@/components/LocationBox";

const PASSES = ["Epic", "Ikon", "Indy"];

/** The start location is saved by the LocationBox itself; keep it when saving the rest. */
const pickHome = (x: Settings) => ({ homeLabel: x.homeLabel, homeLat: x.homeLat, homeLon: x.homeLon, startMode: x.startMode });

export default function SettingsPage() {
  // Settings live on the device, so the form only renders in the browser.
  return useHydrated() ? <SettingsForm /> : <main className="px-4 py-6 text-sm text-neutral-500">Loading…</main>;
}

function SettingsForm() {
  const [s, setS] = useState<Settings>(getSettings);
  const [mock, setMock] = useState(isMockMode);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function save(e: React.FormEvent) {
    e.preventDefault();
    if (!(s.maxDriveMinutes >= 15 && s.maxDriveMinutes <= 480)) return setError("Max drive must be between 15 and 480 minutes.");
    setError(null);
    saveSettings({ ...s, ...pickHome(getSettings()) });
    setMockMode(mock);
    clearPrefix("op:wx:");
    setMsg("Saved.");
  }

  const input = "h-10 rounded-md border border-neutral-300 px-3 text-sm";
  return (
    <main className="mx-auto w-full max-w-md space-y-4 px-4 py-6">
      <Link href="/" className="text-sm text-neutral-600 underline underline-offset-2">
        ← Home
      </Link>
      <h1 className="text-xl font-semibold">Settings</h1>
      <form onSubmit={save} className="space-y-4 text-sm">
        <LocationBox onChange={() => setS((prev) => ({ ...prev, ...pickHome(getSettings()) }))} />
        <p className="text-xs text-neutral-500">
          {s.homeLat.toFixed(3)}, {s.homeLon.toFixed(3)}
        </p>
        <label className="flex flex-col gap-1">
          <span className="font-medium">Default max drive (minutes)</span>
          <input className={input} type="number" min="15" max="480" step="5" value={s.maxDriveMinutes} onChange={(e) => setS({ ...s, maxDriveMinutes: Number(e.target.value) })} />
        </label>
        <fieldset>
          <legend className="mb-1 font-medium">Ski passes you own</legend>
          <div className="flex gap-4">
            {PASSES.map((p) => (
              <label key={p} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={s.passes.includes(p)}
                  onChange={(e) => setS({ ...s, passes: e.target.checked ? [...s.passes, p] : s.passes.filter((x) => x !== p) })}
                />
                {p}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-0.5" checked={mock} onChange={(e) => setMock(e.target.checked)} />
          <span>
            <span className="font-medium">Mock mode</span>
            <span className="block text-xs text-neutral-500">Use generated test weather instead of real forecasts (works offline).</span>
          </span>
        </label>
        {error && <p className="text-red-700">{error}</p>}
        {msg && !error && <p className="text-emerald-800">{msg}</p>}
        <button className="h-10 w-full rounded-md bg-neutral-900 font-medium text-white">Save</button>
      </form>
      <p className="text-xs text-neutral-500">Settings and plans are stored in this browser only. Clearing site data removes them.</p>
    </main>
  );
}
