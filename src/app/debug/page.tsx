"use client";
// Conditions debug (spec Milestone 2): raw and normalized 7-day data for one location (?slug=),
// or a list of all locations.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { activityForType } from "@/lib/activities";
import { getLocationConditions, getRawSources, type LocationConditions } from "@/lib/conditions";
import type { DayConditions } from "@/lib/conditions/types";
import { LOCATIONS, locationBySlug } from "@/lib/data/catalog";
import { getSettings } from "@/lib/settings";
import { getDriveTime } from "@/lib/sources/routing";
import { fmtDateTime, fmtDay, fmtHour, fmtTime } from "@/lib/format";

const r = (x: number) => Math.round(x);
const th = "px-2 py-1 text-left font-medium text-neutral-600 whitespace-nowrap";
const td = "px-2 py-1 whitespace-nowrap tabular-nums";

function DayTable({ days }: { days: DayConditions[] }) {
  const cols = ["Day", "Sun", "Temp °F", "Summit °F", "Summit chill", "Gust", "Summit gust", "Precip %", "Precip in", "Snow in", "Snow 72h", "Since rain", "Cloud"];
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead className="border-b border-neutral-300">
          <tr>{cols.map((c) => <th key={c} className={th}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {days.map((d) => {
            const s = d.summary;
            return (
              <tr key={d.date} className="border-b border-neutral-100">
                <td className={`${td} font-medium`}>{fmtDay(d.date)}</td>
                <td className={td}>{fmtTime(d.sunrise)}–{fmtTime(d.sunset)}</td>
                <td className={td}>{r(s.minTempF)}–{r(s.maxTempF)}</td>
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
  const cols = ["Hour", "Temp", "Feels", "Wind", "Gust", "Dir", "Precip %", "Precip", "Snow", "Cloud", "Vis mi", "Summit temp", "Summit wind", "Summit gust", "Summit chill"];
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-xs">
        <thead className="border-b border-neutral-300">
          <tr>{cols.map((c) => <th key={c} className={th}>{c}</th>)}</tr>
        </thead>
        <tbody>
          {day.hours.map((h) => (
            <tr key={h.time} className="border-b border-neutral-100">
              <td className={td}>{fmtHour(h.localHour)}</td>
              <td className={td}>{r(h.tempF)}</td>
              <td className={td}>{r(h.feelsLikeF)}</td>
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

function OneLocation({ slug }: { slug: string }) {
  const [c, setC] = useState<LocationConditions | null | undefined>(undefined);
  const [raw, setRaw] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    getLocationConditions(slug).then(setC).catch((e: unknown) => setError(String(e)));
    getRawSources(slug).then(setRaw).catch(() => {});
  }, [slug]);
  const loc = locationBySlug(slug);
  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (c === undefined) return <p className="text-sm text-neutral-500">Loading conditions…</p>;
  if (!c || !loc) return <p className="text-sm">Unknown location.</p>;
  const s = getSettings();
  const drive = getDriveTime({ lat: s.homeLat, lon: s.homeLon }, loc);
  return (
    <>
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-xl font-semibold">{c.name}</h1>
        <span className={`rounded px-2 py-0.5 text-xs font-medium ${c.mode === "mock" ? "bg-amber-100 text-amber-900" : "bg-green-100 text-green-900"}`}>
          {c.mode === "mock" ? "Mock data (not a real forecast)" : "Live data"}
        </span>
      </div>
      <p className="mt-1 text-sm text-neutral-600">
        {c.lat.toFixed(4)}, {c.lon.toFixed(4)} · base {c.baseElevationFt.toLocaleString()} ft · high point {c.summitElevationFt.toLocaleString()} ft · about {drive.minutes} min
        from {s.homeLabel} (estimate) ·{" "}
        <a className="underline" href={`https://forecast.weather.gov/MapClick.php?lat=${c.lat}&lon=${c.lon}`} target="_blank" rel="noreferrer">
          NWS forecast
        </a>
      </p>
      <p className="mt-1 text-xs text-neutral-500">{c.sources.map((x) => `${x.source} ${fmtDateTime(x.fetchedAt)}${x.fromCache ? " (cached)" : ""}`).join(" · ")}</p>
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
      <details className="mt-2">
        <summary className="cursor-pointer text-sm font-medium">open-meteo</summary>
        <pre className="mt-1 max-h-96 overflow-auto rounded bg-neutral-100 p-2 text-xs">{JSON.stringify(raw, null, 2)}</pre>
      </details>
    </>
  );
}

function DebugInner() {
  const slug = useSearchParams().get("slug");
  if (slug) return <OneLocation slug={slug} />;
  return (
    <>
      <h1 className="text-xl font-semibold">Conditions debug</h1>
      <ul className="mt-4 grid gap-x-6 gap-y-1 sm:grid-cols-2">
        {LOCATIONS.map((l) => (
          <li key={l.slug} className="text-sm">
            <Link href={`/debug/?slug=${l.slug}`} className="underline underline-offset-2">
              {l.name}
            </Link>{" "}
            <span className="text-neutral-500">· {activityForType(l.type).label} · {l.region}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function DebugPage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6">
      <Link href="/debug/" className="text-sm text-neutral-600 underline underline-offset-2">
        ← All locations
      </Link>
      <div className="mt-3">
        <Suspense fallback={<p className="text-sm text-neutral-500">Loading…</p>}>
          <DebugInner />
        </Suspense>
      </div>
    </main>
  );
}
