"use client";
// Beta sign-in with the shared password.
import { useState } from "react";

export default function Login() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password) return setError("Enter the beta password.");
    setBusy(true);
    setError(null);
    const res = await fetch("/api/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ password }) });
    if (!res.ok) {
      setBusy(false);
      return setError("That password didn't work.");
    }
    const next = new URLSearchParams(window.location.search).get("next");
    window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
  }

  return (
    <main className="mx-auto w-full max-w-sm px-4 py-16">
      <h1 className="text-xl font-semibold">Outing Planner beta</h1>
      <p className="mt-1 text-sm text-neutral-600">Enter the password you were given.</p>
      <form onSubmit={submit} className="mt-6 space-y-3">
        <label htmlFor="pw" className="sr-only">
          Password
        </label>
        <input
          id="pw"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setError(null);
          }}
          className="h-11 w-full rounded-lg border border-neutral-300 px-3"
        />
        {error && <p className="text-sm text-red-700">{error}</p>}
        <button disabled={busy} className="h-11 w-full rounded-lg bg-neutral-900 text-sm font-medium text-white disabled:opacity-60">
          {busy ? "Checking…" : "Continue"}
        </button>
      </form>
    </main>
  );
}
