"use client";
// Plan view (spec section 10, item 2): activity switch, score, why, timing, backup, map, gear,
// logistics, other options. Every number shown comes from the engine's stored output.
import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { ACTIVITIES, type ActivityKey } from "@/lib/activities";
import type { StoredActivity, StoredOption, StoredPlan } from "@/lib/plan/stored";
import { fmtDateTime, fmtDay, fmtTime } from "@/lib/format";
import ScoreBadge, { labelTone } from "./ScoreBadge";
import type { MapPoint } from "./PlanMap";

const PlanMap = dynamic(() => import("./PlanMap"), { ssr: false, loading: () => <div className="h-64 rounded-lg bg-neutral-100" /> });

const routeLine = (o: StoredOption) => {
  const r = o.route;
  if (!r) return null;
  const climb = `${r.elevationGainFt.toLocaleString()} ft ${r.kind === "ride" ? "climbing" : "gain"}`;
  return `${r.routeName} · ${r.distanceMi} mi, ${climb}, ${r.difficulty.replace("_", " ")}`;
};

function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="border-t border-neutral-200 pt-4">
      <div className="mb-2 flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-neutral-500">{title}</h2>
        {right}
      </div>
      {children}
    </section>
  );
}

function TimingStrip({ o }: { o: StoredOption }) {
  const t = o.timing;
  const steps: [string, string][] = t.fromHome
    ? [
        ["Roll out", fmtTime(t.startActivity)],
        ...(t.turnaroundBy ? ([["Turn around", fmtTime(t.turnaroundBy)]] as [string, string][]) : []),
        ["Back home", fmtTime(t.activityEnd)],
        ["Sunset", fmtTime(t.sunset)],
      ]
    : [
        ["Leave by", fmtTime(t.leaveBy)],
        ["Arrive", fmtTime(t.arrive)],
        [o.activity === "ski" ? "First run" : "Start", fmtTime(t.startActivity)],
        [o.activity === "ski" ? "Last run" : "Finish", fmtTime(t.activityEnd)],
        ["Home", fmtTime(t.homeBy)],
      ];
  return (
    <div>
      <ol className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
        {steps.map(([k, v]) => (
          <li key={k} className="rounded-md bg-neutral-100 px-1 py-2 text-center">
            <div className="text-[11px] text-neutral-500">{k}</div>
            <div className="text-sm font-semibold tabular-nums">{v}</div>
          </li>
        ))}
      </ol>
      <p className="mt-1.5 text-xs text-neutral-500">
        {t.fromHome ? "Starts from home." : `${t.driveMinutes} min drive each way${o.driveMethod === "estimate" ? " (estimate)" : ""}, plus a 15-min buffer.`} About{" "}
        {t.activityHours} h of {o.activity === "ski" ? "skiing" : o.activity === "hike" ? "hiking" : "riding"}. Sunrise {fmtTime(t.sunrise)}, sunset {fmtTime(t.sunset)}.
        {o.activity === "hike" && t.turnaroundBy && <> Turn back no later than {fmtTime(t.turnaroundBy)}, wherever you are, to finish before dark.</>}
      </p>
    </div>
  );
}

function WhyList({ o }: { o: StoredOption }) {
  const r = o.result;
  const factors = r.factors.filter((f) => f.weight > 0);
  return (
    <div className="text-sm">
      {r.hardStops.map((h) => (
        <p key={h} className="mb-2 rounded-md bg-red-50 px-3 py-2 font-medium text-red-800">
          No-go: {h}
        </p>
      ))}
      <ul>
        {factors.map((f) => (
          <li key={f.key} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_2rem] items-center gap-3 border-t border-neutral-100 py-1.5 first:border-t-0">
            <span>
              {f.name} <span className="text-xs text-neutral-400">×{f.weight}</span>
            </span>
            <span>
              <span className="block h-1.5 rounded bg-neutral-100">
                <span className={`block h-1.5 rounded ${f.score >= 80 ? "bg-emerald-600" : f.score >= 60 ? "bg-neutral-700" : "bg-amber-500"}`} style={{ width: `${f.score}%` }} />
              </span>
              <span className="mt-0.5 block text-xs text-neutral-600">{f.reason}</span>
            </span>
            <span className="text-right tabular-nums">{f.score}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 border-t border-neutral-100 pt-2 text-xs text-neutral-500">
        Weighted total {r.weightedTotal}
        {r.penalties.map((p) => ` − ${p.points} (${p.reason})`).join("")}
        {r.hardStops.length > 0 ? `, capped at 25 by the no-go` : ""} = {r.score}
      </p>
      {r.warnings.length > 0 && (
        <ul className="mt-2 space-y-1 text-xs text-neutral-700">
          {r.warnings.map((w) => (
            <li key={w}>• {w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Gear({ a }: { a: StoredActivity }) {
  const [checked, setChecked] = useState<Set<string>>(new Set());
  return (
    <ul className="grid gap-x-4 sm:grid-cols-2">
      {a.gear.map((g) => (
        <li key={g.item}>
          <label className="flex items-start gap-2 py-1 text-sm">
            <input
              type="checkbox"
              className="mt-1"
              checked={checked.has(g.item)}
              onChange={() =>
                setChecked((prev) => {
                  const next = new Set(prev);
                  if (next.has(g.item)) next.delete(g.item);
                  else next.add(g.item);
                  return next;
                })
              }
            />
            <span className={checked.has(g.item) ? "text-neutral-400 line-through" : ""}>
              {g.item}
              {g.required && <span className="ml-1 rounded bg-neutral-900 px-1 text-[10px] font-medium uppercase text-white">required</span>}
              <span className="block text-xs text-neutral-500">{g.reason}</span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

export default function PlanView({
  plan,
  actions,
  onSwap,
  extra,
  initialActivity,
}: {
  plan: StoredPlan;
  /** Rendered under the summary; receives the activity tab being shown. */
  actions?: (active: ActivityKey) => ReactNode;
  onSwap?: (activity: ActivityKey) => void;
  extra?: ReactNode;
  initialActivity?: ActivityKey;
}) {
  const available = plan.activities.filter((a) => a.best);
  const [active, setActive] = useState<ActivityKey>(initialActivity ?? plan.winner ?? available[0]?.activity ?? plan.activities[0].activity);
  const a = plan.activities.find((x) => x.activity === active) ?? plan.activities[0];
  const b = a.best;

  const points: MapPoint[] = b
    ? [
        { lat: plan.start.lat, lon: plan.start.lon, label: plan.start.label, kind: "start" },
        { lat: b.location.lat, lon: b.location.lon, label: b.location.name, kind: "destination" },
        ...(a.backup.option && a.backup.option.location.id !== b.location.id
          ? [{ lat: a.backup.option.location.lat, lon: a.backup.option.location.lon, label: `Backup: ${a.backup.option.location.name}`, kind: "backup" as const }]
          : []),
      ]
    : [];

  return (
    <div className="space-y-5">
      {plan.activities.length > 1 && (
        <div className="inline-flex overflow-hidden rounded-lg border border-neutral-300" role="tablist" aria-label="Activity">
          {plan.activities.map((x) => {
            const label = ACTIVITIES.find((k) => k.key === x.activity)?.label ?? x.activity;
            const on = x.activity === active;
            return (
              <button
                key={x.activity}
                role="tab"
                data-activity={x.activity}
                aria-selected={on}
                onClick={() => setActive(x.activity)}
                className={`flex items-center gap-2 px-3.5 py-2 text-sm ${on ? "bg-neutral-900 text-white" : "bg-white text-neutral-700"} border-l border-neutral-300 first:border-l-0`}
              >
                {label}
                {x.best && <span className={`tabular-nums text-xs ${on ? "text-neutral-300" : "text-neutral-500"}`}>{x.best.result.score}</span>}
              </button>
            );
          })}
        </div>
      )}

      {plan.verdict && <p className="text-sm text-neutral-700">{plan.verdict}</p>}

      {!b ? (
        <p className="rounded-lg bg-neutral-100 p-4 text-sm">{a.backup.reason}</p>
      ) : (
        <>
          <header className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold leading-tight">{b.location.name}</h1>
              <p className="mt-1 text-sm text-neutral-600">
                {fmtDay(b.date)} · {b.location.region}, {b.location.state}
              </p>
              {routeLine(b) && <p className="text-sm text-neutral-600">{routeLine(b)}</p>}
            </div>
            <ScoreBadge score={b.result.score} label={b.result.label} />
          </header>

          {a.summary && <p className="text-[15px] leading-relaxed">{a.summary}</p>}
          {actions?.(active)}

          <TimingStrip o={b} />

          <Section title={`Why ${b.result.score}`}>
            <WhyList o={b} />
          </Section>

          {extra}

          <Section title="Map" right={b.location.websiteUrl ? <a href={b.location.websiteUrl} target="_blank" rel="noreferrer" className="text-sm underline underline-offset-2">Website</a> : undefined}>
            <PlanMap key={a.activity} points={points} />
            {a.logistics?.officialMapUrl && (
              <a href={a.logistics.officialMapUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm underline underline-offset-2">
                Official map
              </a>
            )}
          </Section>

          <Section title="Backup">
            {a.backup.option ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-neutral-200 p-3">
                <div className="min-w-0 text-sm">
                  <div className="font-medium">{a.backup.option.location.name}</div>
                  <div className="text-neutral-600">
                    {a.backup.type === "alt_day" ? fmtDay(a.backup.option.date) : "Same day"} · {a.backup.reason}
                    {routeLine(a.backup.option) ? ` · ${a.backup.option.route?.routeName}` : ""}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <ScoreBadge score={a.backup.option.result.score} label={a.backup.option.result.label} size="sm" />
                  {onSwap && (
                    <button onClick={() => onSwap(a.activity)} className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm hover:border-neutral-900">
                      Swap
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-sm text-neutral-600">{a.backup.reason}</p>
            )}
          </Section>

          <Section title="Gear">
            <Gear key={a.activity} a={a} />
          </Section>

          {a.logistics && (
            <Section title="Logistics">
              <dl className="space-y-1.5 text-sm">
                {a.logistics.parking && (
                  <div>
                    <dt className="inline font-medium">Parking: </dt>
                    <dd className="inline text-neutral-700">{a.logistics.parking}</dd>
                  </div>
                )}
                {a.logistics.passes && (
                  <div>
                    <dt className="inline font-medium">Passes and permits: </dt>
                    <dd className="inline text-neutral-700">{a.logistics.passes}</dd>
                  </div>
                )}
                <div>
                  <dt className="inline font-medium">Food stop: </dt>
                  <dd className="inline text-neutral-700">
                    {a.logistics.foodStops.length ? a.logistics.foodStops.map((f) => `${f.name} (${f.kind})`).join(", ") : "None in our list yet"}
                  </dd>
                </div>
                <div>
                  <a href={`https://forecast.weather.gov/MapClick.php?lat=${b.location.lat}&lon=${b.location.lon}`} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                    National Weather Service forecast for this spot
                  </a>
                </div>
                {a.logistics.safetyLinks.map((l) => (
                  <div key={l.url}>
                    <a href={l.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                      {l.label}
                    </a>
                  </div>
                ))}
              </dl>
            </Section>
          )}

          {a.options.length > 1 && (
            <Section title="Other options">
              <ol className="divide-y divide-neutral-100 text-sm">
                {a.options.map((o, i) => (
                  <li key={`${o.location.id}-${o.route?.id ?? 0}`} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0">
                      <span className="text-neutral-400">{i + 1}.</span> {o.location.name}
                      {o.route && <span className="text-neutral-500"> · {o.route.routeName}</span>}
                      <span className="block text-xs text-neutral-500">
                        {o.timing.fromHome ? "From home" : `${o.driveMinutes} min drive`}
                        {o.result.hardStops[0] ? ` · ${o.result.hardStops[0]}` : ""}
                      </span>
                    </span>
                    <ScoreBadge score={o.result.score} label={o.result.label} size="sm" />
                  </li>
                ))}
              </ol>
            </Section>
          )}

          <footer className="space-y-1 border-t border-neutral-200 pt-4 text-xs text-neutral-500">
            {a.logistics?.footer && <p className="text-neutral-700">{a.logistics.footer}</p>}
            <p>
              {plan.mode === "mock" ? (
                <span className={`rounded px-1.5 py-0.5 font-medium ${labelTone("MARGINAL").bg} ${labelTone("MARGINAL").text}`}>Mock data: not a real forecast</span>
              ) : (
                <>Forecast updated {plan.forecastFetchedAt ? fmtDateTime(plan.forecastFetchedAt) : "recently"}</>
              )}
              {" · "}Planned from {plan.start.label}, max {plan.maxDriveMinutes} min drive
            </p>
            {plan.parseNote && <p>{plan.parseNote}</p>}
            {plan.rawText && <p>You asked: “{plan.rawText}”</p>}
          </footer>
        </>
      )}
    </div>
  );
}
