"use client";
// One tap turns a "Today's best" suggestion into a full plan (spec Flow C).
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { TripRequest } from "@/lib/engine/types";
import { createPlan } from "@/lib/plan/create";

export default function PlanItButton({ request, label = "Plan it" }: { request: TripRequest; label?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true);
    setError(null);
    try {
      const data = await createPlan({ request });
      if (data.kind !== "plan") throw new Error(data.question);
      router.push(`/plan/?id=${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Planning failed");
      setBusy(false);
    }
  }
  return (
    <span className="inline-flex flex-col items-end">
      <button onClick={go} disabled={busy} className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium hover:border-neutral-900 disabled:opacity-60">
        {busy ? "Planning…" : label}
      </button>
      {error && <span className="mt-1 text-xs text-red-700">{error}</span>}
    </span>
  );
}
