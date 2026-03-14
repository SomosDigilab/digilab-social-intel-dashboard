import type {
  AnalysisOutput,
  BenchmarkComparison,
  KPIBundle,
  NormalizedData,
  RankedContent,
  ReportSections,
} from "@/types/social";

function fmtPct(value: number | null, digits = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/D";
  return `${(value * 100).toFixed(digits)}%`;
}

function formatMetric(value: number | null): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "N/D";
  return value >= 1 ? value.toFixed(1) : fmtPct(value);
}

function topTheme(content: RankedContent[]): string {
  const counts = new Map<string, number>();
  content.forEach((c) => {
    const key = c.topic || c.content_type || c.format || "General";
    counts.set(key, (counts.get(key) || 0) + 1);
  });
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return top?.[0] || "General";
}

function mainGap(benchmark: BenchmarkComparison[]): string {
  const row = benchmark
    .filter((r) => r.gap !== null)
    .sort((a, b) => Math.abs(b.gap ?? 0) - Math.abs(a.gap ?? 0))[0];
  if (!row) return "No benchmark cuantitativo suficiente";
  return `${row.metric}: ${row.meaning}`;
}

function actionPlanFromGaps(reportGaps: string[]): ReportSections["actionPlan"] {
  const base: ReportSections["actionPlan"] = [
    {
      priority: "P1",
      action: "Instrumentar plantilla de datos por post (reach, saves, shares, CTR, retención)",
      why: "Sin denominadores completos no hay optimización causal",
      owner: "Social Analyst",
      horizon: "Semana 1",
      impact: "Mayor trazabilidad y decisiones más rápidas",
    },
    {
      priority: "P1",
      action: "Diseñar 2 experimentos de formato por semana (hook + CTA)",
      why: "Sube eficiencia de engagement y conversión",
      owner: "Content Strategist",
      horizon: "Semanas 1-4",
      impact: "Mejora de ER y share/save intensity",
    },
    {
      priority: "P2",
      action: "Implementar revisión semanal de benchmark comparable",
      why: "Mantener comparaciones justas por tamaño, nicho y cadencia",
      owner: "Growth Lead",
      horizon: "Semanal",
      impact: "Benchmark accionable y sin sesgos",
    },
    {
      priority: "P3",
      action: "Replicar patrones de top contenidos en serie editorial",
      why: "Escalar lo que ya demuestra señales fuertes",
      owner: "Social Manager",
      horizon: "30 días",
      impact: "Más estabilidad en performance",
    },
  ];

  return base.map((row, idx) => ({
    ...row,
    why: idx === 0 && reportGaps.length ? `${row.why}. Gap principal: ${reportGaps[0]}` : row.why,
  }));
}

export function buildReportSections(
  normalized: NormalizedData,
  kpis: KPIBundle,
  ranked: RankedContent[],
  benchmark: BenchmarkComparison[]
): ReportSections {
  const top3 = ranked.slice(0, 3);
  const mostUsedTheme = topTheme(ranked);
  const biggestGap = mainGap(benchmark);

  const dataGaps = [
    kpis.engagement_rate_by_reach === null ? "Falta reach para parte del contenido" : null,
    kpis.save_rate === null ? "Falta saves/reach para calcular save rate" : null,
    kpis.share_rate === null ? "Falta shares/reach para calcular share rate" : null,
    kpis.ctr === null ? "Falta clicks/impressions para CTR" : null,
    normalized.links.length > 0 && normalized.content.length === 0
      ? "Links públicos sin data estructurada: solo observación cualitativa"
      : null,
  ].filter((x): x is string => Boolean(x));

  const topSnapshot = top3.map((item) => ({
    content_theme: item.topic || item.content_type || item.format || "General",
    platform: item.platform,
    format: item.format || "N/D",
    core_metric_win:
      item.metrics.engagement_rate_by_reach !== null
        ? `ER Reach ${fmtPct(item.metrics.engagement_rate_by_reach)}`
        : `Engagement ${item.metrics.total_engagements}`,
    weakness:
      item.metrics.ctr === null
        ? "Sin señal de CTR"
        : `CTR ${fmtPct(item.metrics.ctr)} necesita sostenerse`,
    decision: item.metrics.performance_index && item.metrics.performance_index > 0.6 ? "Scale" : "Fix",
  })) as ReportSections["contentSnapshot"];

  return {
    executiveSummary: [
      `Dirección actual: ${ranked.length ? "hay base de contenido para optimización" : "data insuficiente para dirección robusta"}.`,
      `Patrón más fuerte: ${mostUsedTheme}.`,
      `Mayor brecha: ${biggestGap}.`,
      `Prioridad inmediata: fortalecer medición de calidad (shares/saves/CTR/retención).`,
    ],
    contentSnapshot: topSnapshot,
    top3Breakdown: top3.map((item, index) => ({
      title: item.content_title || item.content_id,
      url: item.content_url,
      whyLikelyWorked:
        item.metrics.engagement_rate_by_reach !== null
          ? "Eficiencia de engagement superior en su cohorte"
          : "Señales de interacción observables por encima del promedio interno",
      strongestSignals: `Engagement ${item.metrics.total_engagements}, ER Reach ${fmtPct(
        item.metrics.engagement_rate_by_reach
      )}, Save ${fmtPct(item.metrics.save_rate)}, Share ${fmtPct(item.metrics.share_rate)}`,
      replicateNext: index === 0 ? "Replicar formato + hook + CTA en las próximas 2 semanas" : "Testear variación de hook y distribución",
    })),
    quantitativeInsights: [
      `ER por reach: ${formatMetric(kpis.engagement_rate_by_reach)}`,
      `ER por followers: ${formatMetric(kpis.engagement_rate_by_followers)}`,
      `CTR: ${formatMetric(kpis.ctr)}`,
      `Frecuencia de publicación diaria: ${formatMetric(kpis.posting_frequency)}`,
    ],
    qualitativeObservations: [
      `Links públicos cargados: ${normalized.links.length}.`,
      `Notas benchmark cualitativas: ${normalized.benchmarkNotes.length}.`,
      "Public link analysis se trata como complemento, no como fuente principal de métricas privadas.",
    ],
    inferences: [
      "El desempeño puede mejorar si se estandariza medición por pieza y objetivo.",
      "Los top contenidos sugieren oportunidad de escalar formatos con alta guardabilidad/compartibilidad.",
      "Si el benchmark no es comparable por tamaño/nicho/cadencia, la lectura debe considerarse orientativa.",
    ],
    actionPlan: actionPlanFromGaps(dataGaps),
    dataGaps,
  };
}

export function buildAnalysisOutput(args: {
  inputModes: AnalysisOutput["inputModes"];
  normalized: NormalizedData;
  kpis: KPIBundle;
  rankedTop5: RankedContent[];
  benchmarkTable: BenchmarkComparison[];
  report: ReportSections;
  contentWithMetrics: RankedContent[];
  trends: AnalysisOutput["trends"];
}): AnalysisOutput {
  return {
    inputModes: args.inputModes,
    normalized: args.normalized,
    kpis: args.kpis,
    rankedTop5: args.rankedTop5,
    benchmarkTable: args.benchmarkTable,
    report: args.report,
    contentWithMetrics: args.contentWithMetrics,
    trends: args.trends,
  };
}
