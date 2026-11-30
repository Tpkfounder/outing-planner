// Big score + label. The only color in the UI is the score accent (spec section 10).
import type { Label } from "@/lib/engine/types";

export function labelTone(label: Label) {
  if (label === "GREAT" || label === "GOOD") return { text: "text-emerald-800", bg: "bg-emerald-50", bar: "bg-emerald-600", ring: "ring-emerald-200" };
  if (label === "MARGINAL") return { text: "text-amber-800", bg: "bg-amber-50", bar: "bg-amber-500", ring: "ring-amber-200" };
  return { text: "text-red-800", bg: "bg-red-50", bar: "bg-red-600", ring: "ring-red-200" };
}

const WORD: Record<Label, string> = { GREAT: "Great", GOOD: "Good", MARGINAL: "Marginal", POOR: "Poor", "NO-GO": "No-go" };

export default function ScoreBadge({ score, label, size = "lg" }: { score: number; label: Label; size?: "lg" | "sm" }) {
  const t = labelTone(label);
  if (size === "sm") {
    return (
      <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-medium tabular-nums ${t.bg} ${t.text}`}>
        {score} <span className="text-xs">{WORD[label]}</span>
      </span>
    );
  }
  return (
    <div className="flex min-w-20 flex-col items-center">
      <div className="text-4xl font-semibold leading-none tabular-nums">{score}</div>
      <div className={`mt-1.5 rounded-md px-2 py-0.5 text-xs font-medium ${t.bg} ${t.text}`}>{WORD[label]}</div>
    </div>
  );
}
