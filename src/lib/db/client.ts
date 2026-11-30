// Single database client for the app and scripts.
// Local dev: DATABASE_URL=file:./dev.db (SQLite file).
// Production (Vercel): a Turso database — DATABASE_URL=libsql://… plus DATABASE_AUTH_TOKEN.
// The Vercel–Turso integration sets TURSO_DATABASE_URL / TURSO_AUTH_TOKEN; those work too.
import "dotenv/config";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

export const databaseUrl = () => process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || "file:./dev.db";
export const databaseAuthToken = () => process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN || undefined;

export const db = drizzle(createClient({ url: databaseUrl(), authToken: databaseAuthToken() }), { schema });
export { schema };
