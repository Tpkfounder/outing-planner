// GET /api/locations → every active location with its ski stats or hike routes.
import { connection } from "next/server";
import { getMapLocations } from "@/lib/locations";

export async function GET() {
  await connection(); // always read the database at request time
  const locations = await getMapLocations();
  return Response.json({ locations });
}
