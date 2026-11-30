import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const url = process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || "file:./dev.db";
const authToken = process.env.DATABASE_AUTH_TOKEN || process.env.TURSO_AUTH_TOKEN;

// Local SQLite file in dev; Turso (hosted libsql) in production. Same schema and migrations.
export default url.startsWith("file:")
  ? defineConfig({ schema: "./src/lib/db/schema.ts", out: "./drizzle", dialect: "sqlite", dbCredentials: { url } })
  : defineConfig({ schema: "./src/lib/db/schema.ts", out: "./drizzle", dialect: "turso", dbCredentials: { url, authToken } });
