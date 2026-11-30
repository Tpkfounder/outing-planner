import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import PlanPageClient from "@/components/PlanPageClient";
import { loadPlan } from "@/lib/plan/load";
import { getHistory } from "@/lib/plan/rescore";

export const metadata = { title: "Plan · Outing Planner" };

async function PlanLoader({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const found = await loadPlan(Number(id));
  if (!found) notFound();
  const history = await getHistory(found.row.id);
  return <PlanPageClient id={found.row.id} status={found.row.status} plan={found.plan} history={history} savedActivity={found.row.activity} />;
}

export default function PlanPage({ params }: PageProps<"/plan/[id]">) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-5">
      <Link href="/" className="text-sm text-neutral-600 underline underline-offset-2">
        ← New plan
      </Link>
      <div className="mt-4">
        <Suspense fallback={<p className="text-sm text-neutral-500">Loading plan…</p>}>
          <PlanLoader params={params} />
        </Suspense>
      </div>
    </main>
  );
}
