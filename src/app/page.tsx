// Home (spec section 10, item 1): chat box, today's best, saved trips.
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { desc, eq } from "drizzle-orm";
import ChatBox from "@/components/ChatBox";
import PlanItButton from "@/components/PlanItButton";
import ScoreBadge from "@/components/ScoreBadge";
import { ACTIVITIES } from "@/lib/activities";
import { db, schema } from "@/lib/db/client";
import { labelFor } from "@/lib/engine/score/common";
import { fmtDay } from "@/lib/format";
import { listPlans } from "@/lib/plan/load";
import { getTodaysBest } from "@/lib/todaysBest";

const activityLabel = (k: string) => ACTIVITIES.find((a) => a.key === k)?.label ?? k;

async function TodaysBest() {
  await connection();
  const { today, weekend, mode, homeLabel } = await getTodaysBest();
  return (
    <section className="rounded-xl border border-neutral-200 p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">Today&apos;s best near {homeLabel}</h2>
        {mode === "mock" && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">Mock data</span>}
      </div>
      <ul className="mt-2 divide-y divide-neutral-100">
        {today.map((p) => (
          <li key={p.activity} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0 text-sm">
              <div className="text-xs text-neutral-500">{activityLabel(p.activity)}</div>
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
        ))}
      </ul>
      {weekend && (
        <div className="mt-2 flex items-center justify-between gap-3 border-t border-neutral-200 pt-3">
          <div className="min-w-0 text-sm">
            <div className="text-xs text-neutral-500">This weekend · {fmtDay(weekend.date)}</div>
            <div className="font-medium">
              {activityLabel(weekend.activity)} at {weekend.name}
            </div>
            <div className="text-xs text-neutral-600">{weekend.reason}</div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ScoreBadge score={weekend.score} label={weekend.label} size="sm" />
            <PlanItButton request={weekend.request} />
          </div>
        </div>
      )}
    </section>
  );
}

async function SavedTrips() {
  await connection();
  const plans = (await listPlans({ saved: true, limit: 50 })).filter((p) => p.status !== "cancelled");
  const recent = (await listPlans({ saved: false, limit: 5 })).filter((p) => p.status === "draft");
  // Trend arrow: latest vs previous history point.
  const trend = async (id: number) => {
    const h = await db.select().from(schema.planScoreHistory).where(eq(schema.planScoreHistory.planId, id)).orderBy(desc(schema.planScoreHistory.scoredAt)).limit(2);
    if (h.length < 2) return "";
    return h[0].score > h[1].score ? "↑" : h[0].score < h[1].score ? "↓" : "→";
  };
  const arrows = await Promise.all(plans.map((p) => trend(p.id)));
  return (
    <section>
      <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">Saved trips</h2>
      {plans.length === 0 ? (
        <p className="text-sm text-neutral-600">No saved trips yet. Plan one above and tap Save; it&apos;s re-scored every morning and evening until the day.</p>
      ) : (
        <ul className="divide-y divide-neutral-100 rounded-xl border border-neutral-200">
          {plans.map((p, i) => (
            <li key={p.id}>
              <Link href={`/plan/${p.id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-neutral-50">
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
                  <span className="w-3 text-sm text-neutral-500">{arrows[i]}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {recent.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-neutral-400">Recent drafts</h3>
          <ul className="text-sm">
            {recent.map((p) => (
              <li key={p.id}>
                <Link href={`/plan/${p.id}`} className="underline-offset-2 hover:underline">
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

export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 space-y-6 px-4 py-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Outing Planner</h1>
        <nav className="flex gap-4 text-sm text-neutral-600">
          <Link href="/explore" className="hover:text-neutral-900">
            Map
          </Link>
          <Link href="/about" className="hover:text-neutral-900">
            About
          </Link>
        </nav>
      </header>
      <ChatBox />
      <Suspense fallback={<div className="rounded-xl border border-neutral-200 p-4 text-sm text-neutral-500">Finding today&apos;s best…</div>}>
        <TodaysBest />
      </Suspense>
      <Suspense fallback={<p className="text-sm text-neutral-500">Loading saved trips…</p>}>
        <SavedTrips />
      </Suspense>
    </main>
  );
}
