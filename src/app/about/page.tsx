// Terms / disclaimer (spec section 9: required before any public beta).
import Link from "next/link";

export const metadata = { title: "About and disclaimer · Outing Planner" };

export default function About() {
  return (
    <main className="mx-auto w-full max-w-2xl space-y-4 px-4 py-6 text-sm leading-relaxed">
      <Link href="/" className="text-neutral-600 underline underline-offset-2">
        ← Home
      </Link>
      <h1 className="text-xl font-semibold">About and disclaimer</h1>
      <p>
        Outing Planner suggests skiing, hiking and road-cycling plans in the Northeast US. Scores, timing and gear lists are computed in your browser from public forecasts
        (Open-Meteo), rough drive-time estimates, and our own location data, some of which is not yet verified.
      </p>
      <h2 className="font-semibold">Not a safety guarantee</h2>
      <p>
        A high score means conditions look favorable for the factors we measure. It does not mean a route, trail, road or slope is safe. Forecasts are often wrong in the
        mountains, conditions change fast, and our data can be out of date. Check official forecasts, agency trail and road reports, and avalanche forecasts where they apply.
        Turn back if conditions worsen. You are responsible for your own decisions and safety.
      </p>
      <h2 className="font-semibold">Data sources</h2>
      <ul className="list-disc pl-5">
        <li>Weather: Open-Meteo (non-commercial use). Each plan links to the National Weather Service forecast for the spot; check it before you go.</li>
        <li>Drive times: estimates from straight-line distance, not live traffic.</li>
        <li>Maps: © OpenStreetMap contributors.</li>
        <li>Sunrise and sunset: calculated locally.</li>
      </ul>
      <h2 className="font-semibold">Your data</h2>
      <p>There are no accounts. Your settings, plans and saved trips are stored only in this browser on this device. Clearing site data deletes them.</p>
      <h2 className="font-semibold">Beta</h2>
      <p>This is an early beta. Location details marked &quot;not yet verified&quot; may be wrong. Please report problems to the owner.</p>
    </main>
  );
}
