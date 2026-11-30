// Shown by the service worker when there's no connection and the page isn't cached.
export const metadata = { title: "Offline · Outing Planner" };

export default function Offline() {
  return (
    <main className="mx-auto w-full max-w-md px-4 py-16 text-center">
      <h1 className="text-xl font-semibold">You&apos;re offline</h1>
      <p className="mt-2 text-sm text-neutral-600">Plans you opened recently are still available. New plans need a connection to check the forecast.</p>
    </main>
  );
}
