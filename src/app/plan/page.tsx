import Link from "next/link";
import { Suspense } from "react";
import PlanPageClient from "@/components/PlanPageClient";

export const metadata = { title: "Plan · Outing Planner" };

// Plans live in this browser; the page reads ?id= on the client.
export default function PlanPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-5">
      <Link href="/" className="text-sm text-neutral-600 underline underline-offset-2">
        ← Home
      </Link>
      <div className="mt-4">
        <Suspense fallback={<p className="text-sm text-neutral-500">Loading plan…</p>}>
          <PlanPageClient />
        </Suspense>
      </div>
    </main>
  );
}
