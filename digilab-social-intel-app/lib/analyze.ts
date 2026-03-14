import { buildBenchmarkTable } from "@/lib/benchmark";
import { buildTrends, computeKpis } from "@/lib/metrics";
import { detectInputModes, normalizeRows, type MappingOverride } from "@/lib/normalize";
import { buildAnalysisOutput, buildReportSections } from "@/lib/report";
import { rankContent } from "@/lib/ranking";
import type {
  AnalysisOutput,
  BenchmarkAccount,
  BenchmarkNote,
  LinkInput,
  RawRecord,
} from "@/types/social";

export function runAnalysis(params: {
  rows: RawRecord[];
  mappingOverride?: MappingOverride;
  links?: LinkInput[];
  benchmarks?: BenchmarkAccount[];
  benchmarkNotes?: BenchmarkNote[];
}): AnalysisOutput {
  const normalized = normalizeRows(params.rows, {
    mappingOverride: params.mappingOverride,
    links: params.links,
    benchmarks: params.benchmarks,
    benchmarkNotes: params.benchmarkNotes,
  });

  const inputModes = detectInputModes(normalized);
  const ranked = rankContent(normalized.content, normalized.accounts);
  const kpis = computeKpis(ranked, normalized.accounts);
  const benchmarkTable = buildBenchmarkTable(kpis, normalized);
  const report = buildReportSections(normalized, kpis, ranked, benchmarkTable);
  const trends = buildTrends(ranked);

  return buildAnalysisOutput({
    inputModes,
    normalized,
    kpis,
    rankedTop5: ranked.slice(0, 5),
    benchmarkTable,
    report,
    contentWithMetrics: ranked,
    trends,
  });
}
