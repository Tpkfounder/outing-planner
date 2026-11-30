"use client";
// Plan page actions: save, swap to backup, re-score now, cancel; score trend once saved.
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ActivityKey } from "@/lib/activities";
import type { StoredPlan } from "@/lib/plan/stored";
import type { HistoryPoint } from "@/lib/plan/rescore";
import PlanView from "./PlanView";
import ScoreTrend from "./ScoreTrend";

type Status = "draft" | "saved" | "reconsider" | "completed" | "cancelled";

export default function PlanPageClient({
  id,
  status,
  plan,
  history,
  savedActivity,
}: {
  id: number;
  status: Status;
  plan: StoredPlan;
  history: HistoryPoint[];
  savedActivity: ActivityKey;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(action: "save" | "swap" | "rescore" | "cancel", activity: ActivityKey) {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch("/api/plans", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, activity, action }) });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || data.error) throw new Error(data.error ?? "Failed");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed");
    } finally {
      setBusy(null);
    }
  }

  const last = history.at(-1);
  const isSaved = status === "saved" || status === "reconsider";

  return (
    <PlanView
      plan={plan}
      initialActivity={status === "draft" ? undefined : savedActivity}
      onSwap={(a) => act("swap", a)}
      actions={(active) => (
        <ActionBar
          active={active}
          status={status}
          busy={busy}
          error={error}
          lastNote={last?.changeNote ?? null}
          onSave={(a) => act("save", a)}
          onRescore={(a) => act("rescore", a)}
          onCancel={(a) => act("cancel", a)}
        />
      )}
      extra={
        isSaved && history.length > 0 ? (
          <section className="border-t border-neutral-200 pt-4">
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-neutral-500">Score trend</h2>
            <ScoreTrend history={history} />
            <ul className="mt-2 space-y-0.5 text-xs text-neutral-600">
              {history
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
  status: Status;
  busy: string | null;
  error: string | null;
  lastNote: string | null;
  active: ActivityKey;
  onSave: (a: ActivityKey) => void;
  onRescore: (a: ActivityKey) => void;
  onCancel: (a: ActivityKey) => void;
}) {
  const current = () => props.active;
  const btn = "rounded-md px-3.5 py-2 text-sm font-medium disabled:opacity-60";
  return (
    <div className="space-y-2">
      {props.status === "reconsider" && (
        <p className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-900">
          <span className="font-medium">Reconsider:</span> {props.lastNote ?? "conditions have changed."} Consider swapping to the backup.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        {props.status === "draft" ? (
          <button className={`${btn} bg-neutral-900 text-white`} disabled={!!props.busy} onClick={() => props.onSave(current())}>
            {props.busy === "save" ? "Saving…" : "Save this plan"}
          </button>
        ) : (
          <>
            <span className="rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-medium uppercase tracking-wide text-neutral-700">{props.status}</span>
            {(props.status === "saved" || props.status === "reconsider") && (
              <>
                <button className={`${btn} border border-neutral-300`} disabled={!!props.busy} onClick={() => props.onRescore(current())}>
                  {props.busy === "rescore" ? "Checking…" : "Re-score now"}
                </button>
                <button className={`${btn} text-neutral-600`} disabled={!!props.busy} onClick={() => props.onCancel(current())}>
                  Cancel trip
                </button>
              </>
            )}
          </>
        )}
        {props.status === "draft" && <span className="text-xs text-neutral-500">Saved plans are re-scored every morning and evening.</span>}
      </div>
      {props.error && <p className="text-sm text-red-700">{props.error}</p>}
    </div>
  );
}
