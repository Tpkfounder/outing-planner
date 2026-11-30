// POST /api/login { password } → sets the beta cookie if the password matches APP_PASSWORD.
import { AUTH_COOKIE, authToken } from "@/lib/auth";

export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { password?: unknown } | null;
  const expected = process.env.APP_PASSWORD;
  if (!expected) return Response.json({ ok: true });
  if (typeof body?.password !== "string" || body.password !== expected) {
    await new Promise((r) => setTimeout(r, 500)); // slow down guessing
    return Response.json({ error: "Wrong password" }, { status: 401 });
  }
  const res = Response.json({ ok: true });
  res.headers.append(
    "Set-Cookie",
    `${AUTH_COOKIE}=${await authToken(expected)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 90}${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
  );
  return res;
}
