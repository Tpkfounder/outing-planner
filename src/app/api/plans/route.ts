// GET /api/plans → saved plans. POST /api/plans → { id, activity, action: save | swap | rescore | cancel }.
import { z } from "zod";
import { cancelPlan, savePlan, swapToBackup } from "@/lib/plan/actions";
import { listPlans } from "@/lib/plan/load";
import { rescorePlan } from "@/lib/plan/rescore";
import { logEvent } from "@/lib/plan/create";

export async function GET() {
  const plans = await listPlans({ saved: true });
  return Response.json({
    plans: plans.map((p) => ({ id: p.id, activity: p.activity, tripDate: p.tripDate, score: p.currentScore, status: p.status, location: p.locationName })),
  });
}

const body = z.object({
  id: z.number().int().positive(),
  activity: z.enum(["ski", "hike", "ride"]),
  action: z.enum(["save", "swap", "rescore", "cancel"]),
});

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Expected { id, activity, action }" }, { status: 400 });
  const { id, activity, action } = parsed.data;
  try {
    if (action === "save") await savePlan(id, activity);
    if (action === "swap") await swapToBackup(id, activity);
    if (action === "cancel") await cancelPlan(id);
    if (action === "rescore") {
      const r = await rescorePlan(id);
      await logEvent("rescore_viewed", null, { planId: id });
      if (!r) return Response.json({ error: "Couldn't re-score: the trip date may be outside the forecast window." }, { status: 409 });
    }
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: err instanceof Error ? err.message : "Failed" }, { status: 400 });
  }
}

/** Live forecasts for many locations can take a while on a cold cache (Vercel default is lower). */
export const maxDuration = 120;
