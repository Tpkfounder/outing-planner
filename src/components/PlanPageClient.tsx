"use client";
// Plan page (reads ?id= from the URL): save, swap, re-score, cancel; trend chart once saved.
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import type { ActivityKey } from "@/lib/activities";
import { cancelPlan, savePlan, swapToBackup } from "@/lib/plan/actions";
import { rescorePlan } from "@/lib/plan/rescore";
import { getPlan, type PlanStatus } from "@/lib/plan/store";
import { useHydrated } from "@/lib/useHydrated";
import PlanView from "./PlanView";
import ScoreTrend from "./ScoreTrend";

export default function PlanPageClient() {
  const id = useSearchParams().get("id") ?? "";
  const hydrated = useHydrated();
  const [version, setVersion] = useState(0); // bump to re-read the plan after an action
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  void version;
  const rec = hydrated ? getPlan(id) : undefined;
  const reload = () => setVersion((v) => v + 1);

  async function act(action: "save" | "swap" | "rescore" | "cancel", activity: ActivityKey) {
    setBusy(action);
    setError(null);
    try {
      if (action === "save") savePlan(id, activity);
      if (action === "swap") swapToBackup(id, activity);
      if (action === "cancel") cancelPlan(id);
      if (action === "rescore" && !(await rescorePlan(id))) throw new Error("Couldn't re-score: the trip date may be outside the 7-day forecast.");
      reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  if (rec === undefined) return <p className="text-sm text-neutral-500">Loading plan…</p>;
  if (rec === null)
    return (
      <p className="text-sm text-neutral-600">
        This plan isn&apos;t on this device. Plans are saved in the browser where you made them.{" "}
        <Link href="/" className="underline underline-offset-2">
          Make a new plan
        </Link>
      </p>
    );

  const isSaved = rec.status === "saved" || rec.status === "reconsider";
  const last = rec.history.at(-1);
  return (
    <PlanView
      plan={rec.plan}
      initialActivity={rec.status === "draft" ? undefined : rec.activity}
      onSwap={(a) => act("swap", a)}
      actions={(active) => (
        <ActionBar
          status={rec.status}
          busy={busy}
          error={error}
          lastNote={last?.changeNote ?? null}
          onSave={() => act("save", active)}
          onRescore={() => act("rescore", active)}
          onCancel={() => act("cancel", active)}
        />
      )}
      extra={
        isSaved && rec.history.length > 0 ? (
          <section className="border-t border-neutral-200 pt-4">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">Score trend</h2>
            <ScoreTrend history={rec.history} />
            <ul className="mt-2 space-y-0.5 text-xs text-neutral-600">
              {rec.history
                .filter((h) => h.changeNote)
                .slice(-4)
                .reverse()
                .map((h) => (
                  <li key={h.scoredAt}>{h.changeNote}</li>
                ))}
            </ul>
          </section>
        ) : undefined
      }
    />
  );
}

function ActionBar(props: {
  status: PlanStatus;
  busy: string | null;
  error: string | null;
  lastNote: string | null;
  onSave: () => void;
  onRescore: () => void;
  onCancel: () => void;
}) {
  const btn = "rounded-md px-3.5 py-2 text-sm font-medium disabled:opacity-60";
  const active = props.status === "saved" || props.status === "reconsider";
  return (
    <div className="space-y-2">
      {props.status === "reconsider" && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span className="font-medium">Reconsider:</span> {props.lastNote ?? "conditions have changed."} Consider swapping to the backup.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {props.status === "draft" ? (
          <>
            <button className={`${btn} bg-neutral-900 text-white`} disabled={!!props.busy} onClick={props.onSave}>
              Save this plan
            </button>
            <span className="text-xs text-neutral-500">Saved plans are re-scored whenever you open the app.</span>
          </>
        ) : (
          <>
            <span className="rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-medium uppercase tracking-wide text-neutral-700">{props.status}</span>
            {active && (
              <>
                <button className={`${btn} border border-neutral-300`} disabled={!!props.busy} onClick={props.onRescore}>
                  {props.busy === "rescore" ? "Checking…" : "Re-score now"}
                </button>
                <button className={`${btn} text-neutral-600`} disabled={!!props.busy} onClick={props.onCancel}>
                  Cancel trip
                </button>
              </>
            )}
          </>
        )}
      </div>
      {props.error && <p className="text-sm text-red-700">{props.error}</p>}
    </div>
  );
}
