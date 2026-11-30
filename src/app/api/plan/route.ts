// POST /api/plan — chat text (or the fallback form's request) → plan. Spec Flow A.
// Body: { text: string } or { request: TripRequest }
// Returns: { kind: "question", question, field, request } or { kind: "plan", id }
import { z } from "zod";
import { createPlan } from "@/lib/plan/create";
import { tripRequestSchema } from "@/lib/engine/types";

const body = z.union([z.object({ text: z.string().trim().min(3).max(500) }), z.object({ request: tripRequestSchema })]);

export async function POST(req: Request) {
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Send { text } with your request (3–500 characters)." }, { status: 400 });
  try {
    const res = await createPlan(parsed.data);
    return Response.json(res.kind === "plan" ? { kind: "plan", id: res.id } : res);
  } catch (err) {
    console.error("plan failed", err);
    return Response.json({ error: err instanceof Error ? err.message : "Planning failed" }, { status: 500 });
  }
}

/** Live forecasts for many locations can take a while on a cold cache (Vercel default is lower). */
export const maxDuration = 120;
