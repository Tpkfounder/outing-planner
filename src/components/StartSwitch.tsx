"use client";
// "From: Home | My location" — where plans start (owner request 2026-12-02).
import { useState } from "react";
import { getStartPoint, locateMe, setStartMode } from "@/lib/location";
import { getSettings } from "@/lib/settings";

export default function StartSwitch({ onChange }: { onChange: () => void }) {
  const [mode, setMode] = useState<"home" | "here">(() => (getStartPoint().source === "here" ? "here" : "home"));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const homeLabel = getSettings().homeLabel;

  async function useHere() {
    setBusy(true);
    setError(null);
    try {
      await locateMe();
      setStartMode("here");
      setMode("here");
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't get your location.");
    } finally {
      setBusy(false);
    }
  }

  function useHome() {
    setStartMode("home");
    setMode("home");
    setError(null);
    onChange();
  }

  const pill = (on: boolean) => `px-3 py-1.5 text-sm ${on ? "bg-neutral-900 text-white" : "bg-white text-neutral-700"}`;
  return (
    <div>
      <div className="flex items-center gap-2 text-sm">
        <span className="text-neutral-500">From</span>
        <div className="inline-flex overflow-hidden rounded-full border border-neutral-300" role="group" aria-label="Plan from">
          <button type="button" aria-pressed={mode === "home"} onClick={useHome} className={pill(mode === "home")}>
            {homeLabel}
          </button>
          <button type="button" aria-pressed={mode === "here"} onClick={useHere} disabled={busy} className={`${pill(mode === "here")} border-l border-neutral-300`}>
            {busy ? "Locating…" : mode === "here" ? "📍 My location" : "My location"}
          </button>
        </div>
        {mode === "here" && !busy && (
          <button type="button" onClick={useHere} className="text-xs text-neutral-500 underline underline-offset-2">
            Update
          </button>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
