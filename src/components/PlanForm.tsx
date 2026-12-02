"use client";
// Fallback form (spec 8.1): used when the chat parser can't read a request, or by choice.
import { useState } from "react";
import { ACTIVITIES, type ActivityKey } from "@/lib/activities";
import type { TripRequest } from "@/lib/engine/types";

function nextSaturday(): string {
  const now = new Date();
  const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  d.setUTCDate(d.getUTCDate() + ((6 - d.getUTCDay() + 7) % 7));
  return d.toISOString().slice(0, 10);
}

export default function PlanForm({ busy, onSubmit }: { busy: boolean; onSubmit: (r: TripRequest) => void }) {
  const [activities, setActivities] = useState<ActivityKey[]>(["ski", "hike", "ride"]);
  const [date, setDate] = useState(nextSaturday);
  const [maxHours, setMaxHours] = useState("2.5");
  const [backBy, setBackBy] = useState("");
  const [difficulty, setDifficulty] = useState<TripRequest["difficulty"]>("any");
  const [kids, setKids] = useState(false);
  const [dog, setDog] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (activities.length === 0) return setError("Pick at least one activity.");
    const hours = Number(maxHours);
    if (!Number.isFinite(hours) || hours <= 0 || hours > 8) return setError("Enter a drive limit between 0.5 and 8 hours.");
    setError(null);
    onSubmit({
      activities,
      date,
      dateFlex: "exact",
      start: null,
      maxDriveMinutes: Math.round(hours * 60),
      mustBeBackBy: backBy || null,
      earliestDeparture: null,
      difficulty,
      groupNotes: [...(kids ? ["with kids"] : []), ...(dog ? ["with dog"] : [])],
      passes: [],
      preferences: [],
      missingFields: [],
    places: [],
    });
  }

  const input = "h-10 rounded-md border border-neutral-300 px-3 text-sm";
  return (
    <form onSubmit={submit} className="grid gap-3 rounded-lg border border-neutral-200 p-4 text-sm sm:grid-cols-2">
      <fieldset className="sm:col-span-2">
        <legend className="mb-1 font-medium">Activities</legend>
        <div className="flex flex-wrap gap-3">
          {ACTIVITIES.map((a) => (
            <label key={a.key} className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={activities.includes(a.key)}
                onChange={(e) => setActivities((prev) => (e.target.checked ? [...prev, a.key] : prev.filter((k) => k !== a.key)))}
              />
              {a.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1">
        <span className="font-medium">Date</span>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} required />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">Max drive (hours)</span>
        <input type="number" step="0.5" min="0.5" max="8" value={maxHours} onChange={(e) => setMaxHours(e.target.value)} className={input} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">Home by (optional)</span>
        <input type="time" value={backBy} onChange={(e) => setBackBy(e.target.value)} className={input} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-medium">Difficulty</span>
        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as TripRequest["difficulty"])} className={input}>
          <option value="any">Any</option>
          <option value="easy">Easy</option>
          <option value="moderate">Moderate</option>
          <option value="hard">Hard</option>
        </select>
      </label>
      <div className="flex gap-4 sm:col-span-2">
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={kids} onChange={(e) => setKids(e.target.checked)} /> Kids coming
        </label>
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={dog} onChange={(e) => setDog(e.target.checked)} /> Dog coming
        </label>
      </div>
      {error && <p className="text-red-700 sm:col-span-2">{error}</p>}
      <button type="submit" disabled={busy} className="h-10 rounded-md bg-neutral-900 font-medium text-white disabled:opacity-60 sm:col-span-2">
        {busy ? "Planning…" : "Plan it"}
      </button>
    </form>
  );
}
