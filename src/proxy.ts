// Runs before every request: sends visitors without the beta-password cookie to /login.
// Does nothing when APP_PASSWORD isn't set (local development).
import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, authEnabled, isValidCookie } from "./lib/auth";

const OPEN = ["/login", "/api/login", "/api/rescore", "/offline", "/about", "/manifest.webmanifest", "/sw.js"];

export async function proxy(req: NextRequest) {
  if (!authEnabled()) return NextResponse.next();
  const path = req.nextUrl.pathname;
  if (OPEN.some((p) => path === p || path.startsWith(`${p}/`))) return NextResponse.next();
  if (await isValidCookie(req.cookies.get(AUTH_COOKIE)?.value)) return NextResponse.next();
  if (path.startsWith("/api/")) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const url = req.nextUrl.clone();
  url.pathname = "/login";
  url.search = `?next=${encodeURIComponent(path)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Skip static files and Next internals.
  matcher: ["/((?!_next/static|_next/image|icons/|favicon.ico|apple-icon.png).*)"],
};
