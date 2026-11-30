// Shared-password gate for the beta (spec Milestone 5: "basic auth before beta testers").
// Set APP_PASSWORD to turn it on. The cookie holds a hash of the password, never the password.
// TODO(spec M5): replace with per-user email magic links once an email service is set up.

export const AUTH_COOKIE = "op_auth";

export const authEnabled = () => Boolean(process.env.APP_PASSWORD);

/** SHA-256 of the password + a fixed salt, hex. Works in the proxy and in route handlers. */
export async function authToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`outing-planner:${password}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function isValidCookie(value: string | undefined): Promise<boolean> {
  const pw = process.env.APP_PASSWORD;
  if (!pw) return true;
  if (!value) return false;
  return value === (await authToken(pw));
}
