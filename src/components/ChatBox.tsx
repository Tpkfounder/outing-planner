"use client";
// Home chat box (spec Flow A). Sends text to /api/plan; handles the one follow-up question;
// offers the simple form as a fallback.
import { useRouter } from "next/navigation";
import { useState } from "react";
import PlanForm from "./PlanForm";

type ApiResponse = { kind: "plan"; id: number } | { kind: "question"; question: string; field: string } | { error: string };

const EXAMPLES = ["Big hike Saturday, back by 5", "Skiing this weekend, 2.5 hours max", "Easy bike ride tomorrow with the kids"];

export default function ChatBox() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [pending, setPending] = useState<string | null>(null); // original text while a question is open
  const [question, setQuestion] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  async function send(body: unknown) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/plan", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = (await res.json()) as ApiResponse;
      if ("error" in data) throw new Error(data.error);
      if (data.kind === "question") {
        setQuestion(data.question);
        return;
      }
      router.push(`/plan/${data.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again, or use the form.");
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (question && pending) {
      if (!answer.trim()) return setError("Type an answer first.");
      const combined = `${pending}. ${answer.trim()}`;
      setQuestion(null);
      setAnswer("");
      setPending(combined);
      return send({ text: combined });
    }
    if (text.trim().length < 3) return setError("Tell me where or when you'd like to go.");
    setPending(text.trim());
    return send({ text: text.trim() });
  }

  return (
    <div>
      <form onSubmit={submit} className="space-y-2">
        <label htmlFor="ask" className="sr-only">
          Describe your outing
        </label>
        <div className="flex gap-2">
          <input
            id="ask"
            value={question ? answer : text}
            onChange={(e) => {
              setError(null);
              if (question) setAnswer(e.target.value);
              else setText(e.target.value);
            }}
            placeholder={question ? "Your answer" : "Where should I go Saturday?"}
            className="h-12 min-w-0 flex-1 rounded-lg border border-neutral-300 px-4 text-base outline-none focus:border-neutral-900"
            disabled={busy}
            autoFocus
          />
          <button type="submit" disabled={busy} className="h-12 rounded-lg bg-neutral-900 px-5 text-sm font-medium text-white disabled:opacity-60">
            {busy ? "Planning…" : question ? "Answer" : "Plan"}
          </button>
        </div>
        {question && <p className="rounded-lg bg-neutral-100 px-3 py-2 text-sm">{question}</p>}
        {busy && <p className="text-sm text-neutral-500">Checking forecasts and drive times…</p>}
        {error && <p className="text-sm text-red-700">{error}</p>}
      </form>

      {!question && !busy && (
        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" onClick={() => setText(ex)} className="rounded-full border border-neutral-300 px-3 py-1 text-sm text-neutral-700 hover:border-neutral-900">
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
