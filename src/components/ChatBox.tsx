"use client";
// Home search box (spec Flow A). Type a place ("Mount Washington") or a trip ("big hike
// Saturday, back by 5"). Matching places show as you type; tap one to plan it.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { suggestPlaces, type PlaceHit } from "@/lib/data/placeSearch";
import { createPlan, type CreatePlanInput } from "@/lib/plan/create";
import PlanForm from "./PlanForm";

const EXAMPLES = ["Big hike Saturday, back by 5", "Skiing this weekend, 2.5 hours max", "Easy bike ride tomorrow with the kids"];

export default function ChatBox() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [focused, setFocused] = useState(false);

  const suggestions: PlaceHit[] = focused && !busy ? suggestPlaces(text) : [];

  async function send(body: CreatePlanInput) {
    setBusy(true);
    setError(null);
    try {
      const data = await createPlan(body);
      router.push(`/plan/?id=${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again, or use the form.");
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur(); // close the phone keyboard
    if (text.trim().length < 2) return setError("Type a place (like Mount Washington) or a trip (like big hike Saturday).");
    return send({ text: text.trim() });
  }

  function pickPlace(p: PlaceHit) {
    setText(p.name);
    setFocused(false);
    return send({ text: p.name });
  }

  return (
    <div>
      <form onSubmit={submit} className="relative space-y-2" role="search">
        <label htmlFor="ask" className="sr-only">
          Search a place or describe a trip
        </label>
        <div className="flex gap-2">
          <input
            id="ask"
            type="search"
            enterKeyHint="go"
            autoComplete="off"
            value={text}
            onChange={(e) => {
              setError(null);
              setText(e.target.value);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setTimeout(() => setFocused(false), 150)}
            placeholder="Search a place or describe a trip"
            className="h-12 min-w-0 flex-1 rounded-lg border border-neutral-300 px-4 text-base outline-none focus:border-neutral-900"
            disabled={busy}
          />
          <button type="submit" disabled={busy} className="h-12 shrink-0 rounded-lg bg-neutral-900 px-5 text-sm font-medium text-white disabled:opacity-60">
            {busy ? "Planning…" : "Plan"}
          </button>
        </div>

        {suggestions.length > 0 && (
          <ul className="absolute inset-x-0 top-12 z-[1000] mt-1 overflow-hidden rounded-lg border border-neutral-200 bg-white shadow-lg">
            {suggestions.map((p) => (
              <li key={p.slug}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pickPlace(p)}
                  className="flex w-full items-baseline justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-neutral-50 active:bg-neutral-100"
                >
                  <span className="font-medium">{p.name}</span>
                  <span className="shrink-0 text-xs text-neutral-500">
                    {p.activity} · {p.state}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {busy && (
          <p className="flex items-center gap-2 text-sm text-neutral-600" role="status">
            <span className="inline-block h-3 w-3 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-900" />
            Checking forecasts and drive times…
          </p>
        )}
        {error && (
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
      </form>

      {!busy && (
        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" onClick={() => send({ text: ex })} className="rounded-full border border-neutral-300 px-3 py-1 text-sm text-neutral-700 hover:border-neutral-900">
              {ex}
            </button>
          ))}
        </div>
      )}

      <button type="button" onClick={() => setShowForm((s) => !s)} className="mt-4 text-sm text-neutral-600 underline underline-offset-2">
        {showForm ? "Hide the form" : "Use a form instead"}
      </button>
      {showForm && (
        <div className="mt-3">
          <PlanForm busy={busy} onSubmit={(request) => send({ request })} />
        </div>
      )}
    </div>
  );
}
