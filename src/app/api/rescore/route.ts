// Re-score all saved plans (spec Flow B). Hit by the scheduler: Vercel Cron sends
// GET with "Authorization: Bearer $CRON_SECRET"; scripts/rescore.ts runs the same code locally.
import { rescoreAll } from "@/lib/plan/rescore";

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production"; // open in dev only
  return req.headers.get("authorization") === `Bearer ${secret}`;
}

async function handle(req: Request) {
  if (!authorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const results = await rescoreAll();
  return Response.json({ rescored: results.length, results });
}

export const GET = handle;
export const POST = handle;

/** Live forecasts for many locations can take a while on a cold cache (Vercel default is lower). */
export const maxDuration = 120;
