// Empties conditions_cache so the next request fetches fresh data.
// Run: npm run cache:clear
import { db, schema } from "../src/lib/db/client";

db.delete(schema.conditionsCache)
  .then(() => console.log("conditions_cache cleared"))
  .catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
