import Link from "next/link";

// Home. The chat box, today's best and saved trips arrive in Milestones 4–6.
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
      <h1 className="text-2xl font-semibold">Outing Planner</h1>
      <p className="mt-2 text-neutral-600">Skiing and hiking plans for the Northeast. Milestone 1: seed data and map.</p>
      <Link href="/explore" className="mt-6 inline-block rounded-md bg-black px-4 py-2 text-sm font-medium text-white">
        Explore the map →
      </Link>
    </main>
  );
}
