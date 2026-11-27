// Single database client for the app and scripts.
import "dotenv/config";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import * as schema from "./schema";

const url = process.env.DATABASE_URL ?? "file:./dev.db";

export const db = drizzle(createClient({ url }), { schema });
export { schema };
