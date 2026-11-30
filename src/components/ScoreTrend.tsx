"use client";
// Score trend for a saved plan (spec section 10). Chart.js via react-chartjs-2.
import { CategoryScale, Chart, Filler, LinearScale, LineElement, PointElement, Tooltip } from "chart.js";
import { Line } from "react-chartjs-2";
import type { HistoryPoint } from "@/lib/plan/rescore";
import { fmtDateTime } from "@/lib/format";

Chart.register(LineElement, PointElement, LinearScale, CategoryScale, Tooltip, Filler);

export default function ScoreTrend({ history }: { history: HistoryPoint[] }) {
  const labels = history.map((h) => fmtDateTime(h.scoredAt));
  return (
    <div className="h-40">
      <Line
        data={{
          labels,
          datasets: [
            { label: "Plan", data: history.map((h) => h.score), borderColor: "#171717", backgroundColor: "#171717", tension: 0.25, pointRadius: 3 },
            {
              label: "Backup",
              data: history.map((h) => h.backupScore),
              borderColor: "#a3a3a3",
              backgroundColor: "#a3a3a3",
              borderDash: [4, 4],
              tension: 0.25,
              pointRadius: 2,
              spanGaps: true,
            },
          ],
        }}
        options={{
          maintainAspectRatio: false,
          animation: false,
          scales: {
            y: { min: 0, max: 100, ticks: { stepSize: 25 }, grid: { color: "#f0f0f0" } },
            x: { ticks: { maxRotation: 0, autoSkip: true, maxTicksLimit: 4, font: { size: 10 } }, grid: { display: false } },
          },
          plugins: { tooltip: { mode: "index", intersect: false } },
        }}
      />
    </div>
  );
}
