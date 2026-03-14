import type {
  BenchmarkComparison,
  BenchmarkAccount,
  KPIBundle,
  NormalizedData,
} from "@/types/social";

function mean(values: Array<number | null | undefined>): number | null {
  const valid = values.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  if (!valid.length) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

function gapMeaning(metric: string, gap: number | null): string {
  if (gap === null) return "No comparable cuantitativo disponible";
  if (Math.abs(gap) < 0.0001) return "En línea con pares";

  const up = gap > 0;
  const labels: Record<string, [string, string]> = {
    engagement_rate_by_reach: ["outperforms", "underperforms"],
    engagement_rate_by_followers: ["outperforms", "underperforms"],
    save_rate: ["más intención de guardado", "menor intención de guardado"],
    share_rate: ["más compartibilidad", "menor compartibilidad"],
    comment_rate: ["más conversación", "menos conversación"],
    ctr: ["mejor señal de conversión", "señal de conversión más débil"],
    retention_rate: ["retención más fuerte", "retención más débil"],
    follower_growth_rate: ["crece más rápido", "crece más lento"],
    posting_frequency: ["publica más frecuentemente", "publica menos frecuentemente"],
  };

  const pair = labels[metric] || ["por encima", "por debajo"];
  return up ? pair[0] : pair[1];
}

export function buildBenchmarkTable(
  kpis: KPIBundle,
  normalized: NormalizedData
): BenchmarkComparison[] {
  const peerRows: BenchmarkAccount[] = normalized.benchmarks || [];

  const peerEr = mean(peerRows.map((p) => p.avg_engagement));
  const peerViews = mean(peerRows.map((p) => p.avg_views));
  const peerPostFreq = mean(peerRows.map((p) => p.posting_frequency));

  const comparisons: Array<{ metric: keyof KPIBundle; peer: number | null }> = [
    { metric: "engagement_rate_by_reach", peer: peerEr },
    { metric: "engagement_rate_by_followers", peer: peerEr },
    { metric: "save_rate", peer: null },
    { metric: "share_rate", peer: null },
    { metric: "comment_rate", peer: null },
    { metric: "ctr", peer: null },
    { metric: "retention_rate", peer: null },
    { metric: "follower_growth_rate", peer: null },
    { metric: "posting_frequency", peer: peerPostFreq || peerViews },
  ];

  return comparisons.map((row) => {
    const accountValue = kpis[row.metric];
    const gap =
      accountValue !== null && row.peer !== null ? accountValue - row.peer : null;

    return {
      metric: row.metric,
      account_value: accountValue,
      peer_value: row.peer,
      gap,
      meaning: gapMeaning(row.metric, gap),
    };
  });
}
