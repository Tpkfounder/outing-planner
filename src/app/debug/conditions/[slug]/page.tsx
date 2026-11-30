// Debug view of one location's conditions: sources, 7-day summary, hourly detail, raw JSON.
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getLocationConditions, getRawSources } from "@/lib/conditions";
import type { DayConditions } from "@/lib/conditions/types";
import { db, schema } from "@/lib/db/client";
import { getDriveTime } from "@/lib/sources/routing";
import { DEFAULT_HOME } from "@/lib/config";
import { fmtDateTime, fmtDay, fmtHour, fmtTime } from "@/lib/format";

export const metadata = { title: "Conditions · Outing Planner" };

const r = (x: number) => Math.round(x);
const th = "px-2 py-1 text-left font-medium text-neutral-600 whitespace-nowrap";
const td = "px-2 py-1 whitespace-nowrap tabular-nums";

async function homeBase() {
  const [u] = await db.select().from(schema.users).limit(1);
  return u ? { label: u.homeLabel, lat: u.homeLat, lon: u.homeLon } : DEFAULT_HOME;
}

function DayTable({ days }: { days: DayConditions[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead className="border-b border-neutral-300">
          <tr>
            <th className={th}>Day</th>
            <th className={th}>Sun</th>
            <th className={th}>Temp °F</th>
            <th className={th}>Summit °F</th>
            <th className={th}>Summit wind chill</th>
            <th className={th}>Gust mph</th>
            <th className={th}>Summit gust</th>
            <th className={th}>Precip %</th>
            <th className={th}>Precip in</th>
            <th className={th}>Snow in</th>
            <th className={th}>Snow 72h</th>
            <th className={th}>Since rain</th>
            <th className={th}>Cloud</th>
          </tr>
        </thead>
        <tbody>
          {days.map((d) => {
            const s = d.summary;
            return (
              <tr key={d.date} className="border-b border-neutral-100">
                <td className={`${td} font-medium`}>{fmtDay(d.date)}</td>
                <td className={td}>
                  {fmtTime(d.sunrise)}–{fmtTime(d.sunset)}
                </td>
                <td className={td}>
                  {r(s.minTempF)}–{r(s.maxTempF)}
                </td>
                <td className={td}>{r(s.summitMinTempF)}</td>
                <td className={td}>{r(s.summitMinWindChillF)}</td>
                <td className={td}>{r(s.maxGustMph)}</td>
                <td className={td}>{r(s.summitMaxGustMph)}</td>
                <td className={td}>{s.maxPrecipProbPct}</td>
                <td className={td}>{s.totalPrecipIn.toFixed(2)}</td>
                <td className={td}>{s.totalSnowIn.toFixed(1)}</td>
                <td className={td}>{s.snowLast72hIn.toFixed(1)}</td>
                <td className={td}>{s.hoursSinceRain === null ? "—" : `${s.hoursSinceRain} h`}</td>
                <td className={td}>{s.avgCloudPct}%</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function HourTable({ day }: { day: DayConditions }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead className="border-b border-neutral-300">
          <tr>
            {["Hour", "Temp", "Feels", "NWS temp", "Wind", "Gust", "Dir", "Precip %", "Precip", "Snow", "Cloud", "Vis mi", "Summit temp", "Summit wind", "Summit gust", "Summit chill"].map((h) => (
              <th key={h} className={th}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {day.hours.map((h) => (
            <tr key={h.time} className="border-b border-neutral-100">
              <td className={td}>{fmtHour(h.localHour)}</td>
              <td className={td}>{r(h.tempF)}</td>
              <td className={td}>{r(h.feelsLikeF)}</td>
              <td className={td}>{h.nwsTempF ?? "—"}</td>
              <td className={td}>{r(h.windMph)}</td>
              <td className={td}>{r(h.gustMph)}</td>
              <td className={td}>{h.windDirDeg}°</td>
              <td className={td}>{h.precipProbPct}</td>
              <td className={td}>{h.precipIn.toFixed(2)}</td>
              <td className={td}>{h.snowIn.toFixed(2)}</td>
              <td className={td}>{h.cloudPct}%</td>
              <td className={td}>{h.visibilityMi ?? "—"}</td>
              <td className={td}>{r(h.summitTempF)}</td>
              <td className={td}>{r(h.summitWindMph)}</td>
              <td className={td}>{r(h.summitGustMph)}</td>
              <td className={td}>{r(h.summitWindChillF)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function ConditionsView({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const c = await getLocationConditions(slug);
  if (!c) notFound();
  const raw = await getRawSources(slug);
  const home = await homeBase();
  const drive = await getDriveTime(home, { lat: c.lat, lon: c.lon });

  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-xl font-semibold">{c.name}</h1>
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${c.mode === "mock" ? "bg-amber-100 text-amber-900" : "bg-green-100 text-green-900"}`}>
          {c.mode === "mock" ? "Mock data (not a real forecast)" : "Live data"}
        </span>
      </div>
      <p className="mt-1 text-sm text-neutral-600">
        {c.lat.toFixed(4)}, {c.lon.toFixed(4)} · base {c.baseElevationFt.toLocaleString()} ft · summit / high point {c.summitElevationFt.toLocaleString()} ft ·
        drive from {home.label}: {drive.minutes} min{drive.method === "estimate" ? " (straight-line estimate)" : ""}
      </p>
      <p className="mt-1 text-xs text-neutral-500">
        {c.sources.map((s) => `${s.source} ${fmtDateTime(s.fetchedAt)}${s.fromCache ? " (cached)" : ""}`).join(" · ")}
      </p>

      {c.warnings.length > 0 && (
        <ul className="mt-3 rounded border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
          {c.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
      {c.alerts.length > 0 && (
        <ul className="mt-3 rounded border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900">
          {c.alerts.map((a) => (
            <li key={`${a.event}-${a.ends}`}>
              <span className="font-medium">{a.event}</span>
              {a.headline ? ` — ${a.headline}` : ""}
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-6 text-base font-semibold">7-day summary</h2>
      <DayTable days={c.days} />

      <h2 className="mt-6 text-base font-semibold">Hourly</h2>
      {c.days.map((d, i) => (
        <details key={d.date} open={i === 0} className="mt-2">
          <summary className="cursor-pointer text-sm font-medium">{fmtDay(d.date)}</summary>
          <HourTable day={d} />
        </details>
      ))}

      <h2 className="mt-6 text-base font-semibold">Raw source data</h2>
      {raw &&
        Object.entries(raw).map(([name, value]) => (
          <details key={name} className="mt-2">
            <summary className="cursor-pointer text-sm font-medium">{name}</summary>
            <pre className="mt-1 max-h-96 overflow-auto rounded bg-neutral-100 p-2 text-xs">{JSON.stringify(value, null, 2)}</pre>
          </details>
        ))}
    </>
  );
}

export default function ConditionsPage({ params }: PageProps<"/debug/conditions/[slug]">) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6">
      <Link href="/debug/conditions" className="text-sm text-neutral-600 underline underline-offset-2">
        ← All locations
      </Link>
      <div className="mt-3">
        <Suspense fallback={<p className="text-sm text-neutral-500">Loading conditions…</p>}>
          <ConditionsView params={params} />
        </Suspense>
      </div>
    </main>
  );
}
