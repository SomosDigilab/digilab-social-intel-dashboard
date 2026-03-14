import type { AnalysisOutput } from "@/types/social";

function downloadBlob(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportSummaryJson(output: AnalysisOutput) {
  downloadBlob(
    "social-intel-summary.json",
    JSON.stringify(output, null, 2),
    "application/json"
  );
}

export function exportKpiCsv(output: AnalysisOutput) {
  const rows = [
    ["kpi", "value"],
    ...Object.entries(output.kpis).map(([key, value]) => [key, value === null ? "N/D" : String(value)]),
  ];

  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n");

  downloadBlob("social-intel-kpis.csv", csv, "text/csv;charset=utf-8");
}

export function exportTopContentCsv(output: AnalysisOutput) {
  const rows = [
    ["content_id", "title", "platform", "publish_date", "performance_index", "total_engagements"],
    ...output.rankedTop5.map((c) => [
      c.content_id,
      c.content_title || "",
      c.platform,
      c.publish_date || "",
      c.metrics.performance_index ?? "N/D",
      c.metrics.total_engagements,
    ]),
  ];

  const csv = rows
    .map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
    .join("\n");

  downloadBlob("social-intel-top-content.csv", csv, "text/csv;charset=utf-8");
}
