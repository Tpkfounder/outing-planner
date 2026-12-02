"use client";
// Home (spec section 10, item 1): chat box, today's best, saved trips. Opening the app
// re-scores saved plans that are more than a few hours old (spec 3a replaces the cron).
import Link from "next/link";
import { useEffect, useState } from "react";
import { ACTIVITIES } from "@/lib/activities";
import { isMockMode } from "@/lib/config";
import { labelFor } from "@/lib/engine/score/common";
import { fmtDay } from "@/lib/format";
import { rescoreDue } from "@/lib/plan/rescore";
import { listPlans, type PlanRecord } from "@/lib/plan/store";
import { getTodaysBest, type BestPick } from "@/lib/todaysBest";
import { useHydrated } from "@/lib/useHydrated";
import { freshPosition, lastPosition, locateMe } from "@/lib/location";
import { getSettings } from "@/lib/settings";
import { milesBetween } from "@/lib/sources/mock";
import ChatBox from "./ChatBox";
import StartSwitch from "./StartSwitch";
import PlanItButton from "./PlanItButton";
import ScoreBadge from "./ScoreBadge";

const activityLabel = (k: string) => ACTIVITIES.find((a) => a.key === k)?.label ?? k;

function Pick({ p, heading }: { p: BestPick; heading: string }) {
  return (
    <li className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0 text-sm">
        <div className="text-xs text-neutral-500">{heading}</div>
        <div className="font-medium">
          {p.name}
          {p.route && <span className="font-normal text-neutral-500"> · {p.route}</span>}
        </div>
        <div className="text-xs text-neutral-600">{p.reason}</div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <ScoreBadge score={p.score} label={p.label} size="sm" />
        <PlanItButton request={p.request} />
      </div>
    </li>
  );
}

function TodaysBest() {
  const [data, setData] = useState<Awaited<ReturnType<typeof getTodaysBest>> | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getTodaysBest()
      .then(setData)
      .catch(() => setError("Couldn't load forecasts. Check your connection and reload."));
  }, []);
  return (
    <section className="rounded-xl border border-neutral-200 p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Today&apos;s best{data ? ` near ${data.homeLabel}` : ""}</h2>
        {data?.mode === "mock" && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">Mock data</span>}
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {!data && !error && <p className="mt-2 text-sm text-neutral-500">Checking forecasts…</p>}
      {data && (
        <ul className="mt-1 divide-y divide-neutral-100">
          {data.today.map((p) => (
            <Pick key={p.activity} p={p} heading={activityLabel(p.activity)} />
          ))}
          {data.weekend && <Pick p={data.weekend} heading={`This weekend · ${fmtDay(data.weekend.date)} · ${activityLabel(data.weekend.activity)}`} />}
        </ul>
      )}
    </section>
  );
}

function SavedTrips() {
  const hydrated = useHydrated();
  const [version, setVersion] = useState(0); // bump to re-read after re-scoring
  const [checking, setChecking] = useState(true);
  useEffect(() => {
    rescoreDue().finally(() => {
      setChecking(false);
      setVersion((v) => v + 1);
    });
  }, []);
  void version;
  const plans: PlanRecord[] = hydrated ? listPlans() : [];
  const saved = plans.filter((p) => p.status === "saved" || p.status === "reconsider" || p.status === "completed");
  const drafts = plans.filter((p) => p.status === "draft").slice(0, 5);
  const arrow = (p: PlanRecord) => {
    const [a, b] = p.history.slice(-2);
    if (!a || !b) return "";
    return b.score > a.score ? "↑" : b.score < a.score ? "↓" : "→";
  };
  return (
    <section>
      <h2 className="mb-2 flex items-baseline justify-between text-sm font-semibold uppercase tracking-wide text-neutral-500">
        Saved trips {checking && <span className="text-xs font-normal normal-case tracking-normal">re-scoring…</span>}
      </h2>
      {saved.length === 0 ? (
        <p className="text-sm text-neutral-600">No saved trips yet. Plan one above and tap Save; it&apos;s re-scored each time you open the app until the day.</p>
      ) : (
        <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
          {saved.map((p) => (
            <li key={p.id}>
              <Link href={`/plan/?id=${p.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-neutral-50">
                <span className="min-w-0 text-sm">
                  <span className="font-medium">{p.locationName}</span>
                  <span className="block text-xs text-neutral-500">
                    {activityLabel(p.activity)} · {fmtDay(p.tripDate)}
                    {p.status === "reconsider" && <span className="ml-1 font-medium text-amber-800">· Reconsider</span>}
                    {p.status === "completed" && " · Completed"}
                  </span>
                </span>
                <span className="flex items-center gap-1.5">
                  {p.currentScore !== null && <ScoreBadge score={p.currentScore} label={labelFor(p.currentScore)} size="sm" />}
                  <span className="w-3 text-sm text-neutral-500">{arrow(p)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {drafts.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">Recent plans</h3>
          <ul className="text-sm">
            {drafts.map((p) => (
              <li key={p.id}>
                <Link href={`/plan/?id=${p.id}`} className="underline-offset-2 hover:underline">
                  {p.locationName}
                </Link>{" "}
                <span className="text-neutral-500">
                  · {activityLabel(p.activity)} · {fmtDay(p.tripDate)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

export default function HomeClient() {
  const hydrated = useHydrated();
  const mock = hydrated && isMockMode();
  const [startVersion, setStartVersion] = useState(0); // bump → Today's best reloads

  // "My location" mode: refresh the position on open; reload only if you've moved ~2 miles.
  useEffect(() => {
    if (getSettings().startMode !== "here") return;
    const before = lastPosition();
    const wasFresh = freshPosition() !== null;
    locateMe()
      .then((now) => {
        if (!wasFresh || !before || milesBetween(before, now) > 2) setStartVersion((v) => v + 1);
      })
      .catch(() => {});
  }, []);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 px-4 py-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Outing Planner</h1>
        <nav className="flex gap-4 text-sm text-neutral-600">
          <Link href="/explore/" className="hover:text-neutral-900">
            Map
          </Link>
          <Link href="/settings/" className="hover:text-neutral-900">
            Settings
          </Link>
          <Link href="/about/" className="hover:text-neutral-900">
            About
          </Link>
        </nav>
      </header>
      {mock && <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">Mock mode is on: weather is generated test data. Turn it off in Settings.</p>}
      <div className="space-y-3">
        {hydrated && <StartSwitch onChange={() => setStartVersion((v) => v + 1)} />}
        <ChatBox />
      </div>
      <TodaysBest key={startVersion} />
      <SavedTrips />
    </main>
  );
}
