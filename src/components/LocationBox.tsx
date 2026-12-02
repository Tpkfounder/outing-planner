"use client";
// "Starting from" box (owner request 2026-12-02): type a town or ZIP, pick it, and plans and
// Today's best update right away. 📍 uses the phone's GPS instead. Saved on this device.
import { useEffect, useRef, useState } from "react";
import { locateMe } from "@/lib/location";
import { getSettings, saveSettings } from "@/lib/settings";
import { searchTowns, type Town } from "@/lib/sources/geocode";

export default function LocationBox({ onChange }: { onChange?: () => void }) {
  const [current, setCurrent] = useState(() => getSettings().homeLabel);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const [results, setResults] = useState<Town[]>([]);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Look up towns 300 ms after typing stops.
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!editing || text.trim().length < 2) return;
    timer.current = setTimeout(() => {
      setSearching(true);
      searchTowns(text)
        .then((r) => {
          setResults(r);
          setError(r.length ? null : "No Northeast town found. Try a ZIP code.");
        })
        .catch(() => setError("Couldn't look that up. Check your connection."))
        .finally(() => setSearching(false));
    }, 300);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [text, editing]);

  function choose(label: string, lat: number, lon: number) {
    saveSettings({ ...getSettings(), homeLabel: label, homeLat: lat, homeLon: lon, startMode: "home" });
    setCurrent(label);
    setEditing(false);
    setText("");
    setResults([]);
    setError(null);
    onChange?.();
  }

  async function useGps() {
    setLocating(true);
    setError(null);
    try {
      const p = await locateMe();
      choose("Current location", +p.lat.toFixed(4), +p.lon.toFixed(4));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't get your location.");
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className="relative">
      <label htmlFor="start" className="mb-1 block text-xs font-medium text-neutral-500">
        Starting from
      </label>
      <div className="flex gap-2">
        <input
          id="start"
          type="text"
          inputMode="search"
          autoComplete="postal-code"
          enterKeyHint="search"
          value={editing ? text : current}
          onFocus={() => {
            setEditing(true);
            setText("");
          }}
          onBlur={() => setTimeout(() => setEditing(false), 200)}
          onChange={(e) => {
            setText(e.target.value);
            setError(null);
            if (e.target.value.trim().length < 2) setResults([]);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && results[0]) {
              e.preventDefault();
              choose(results[0].label, results[0].lat, results[0].lon);
              (e.target as HTMLInputElement).blur();
            }
          }}
          placeholder="Town or ZIP code"
          className="h-11 min-w-0 flex-1 rounded-lg border border-neutral-300 px-3 text-base outline-none focus:border-neutral-900"
        />
        <button
          type="button"
          onClick={useGps}
          disabled={locating}
          aria-label="Use my current location"
          title="Use my current location"
          className="h-11 w-11 shrink-0 rounded-lg border border-neutral-300 text-lg disabled:opacity-60"
        >
          {locating ? "…" : "📍"}
        </button>
      </div>

      {editing && (searching || results.length > 0) && (
        <ul className="absolute inset-x-0 z-[1001] mt-1 overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-lg">
          {searching && results.length === 0 && <li className="px-4 py-3 text-sm text-neutral-500">Searching…</li>}
          {results.map((t) => (
            <li key={`${t.label}-${t.lat}`}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(t.label, t.lat, t.lon)}
                className="flex w-full items-baseline justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-neutral-50 active:bg-neutral-100"
              >
                <span className="font-medium">{t.label}</span>
                {t.zip && !t.label.endsWith(t.zip) && <span className="text-xs text-neutral-500">{t.zip}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
