"use client";

import { useMemo, useState } from "react";
import { runAnalysis } from "@/lib/analyze";
import { exportKpiCsv, exportSummaryJson, exportTopContentCsv } from "@/lib/export";
import { parseTabularFile } from "@/lib/file-parse";
import { fmtDate, fmtNumber, fmtPercent } from "@/lib/format";
import { sampleBenchmarkNotes, sampleBenchmarks, sampleLinks, sampleRows } from "@/lib/mock-data";
import {
  inferMapping,
  normalizeKey,
  normalizeBenchmarkRows,
  parsePastedTable,
  type MappingOverride,
  toDateString,
} from "@/lib/normalize";
import { contentFields } from "@/lib/schema";
import { computeKpis } from "@/lib/metrics";
import { buildBenchmarkTable } from "@/lib/benchmark";
import { buildReportSections } from "@/lib/report";
import type {
  AnalysisOutput,
  BenchmarkAccount,
  BenchmarkNote,
  Platform,
  RawRecord,
  RankedContent,
} from "@/types/social";
import { TrendChart } from "@/components/trend-chart";

const emptyBenchmark: BenchmarkAccount = {
  benchmark_name: "",
  platform: "instagram",
  handle_or_url: "",
  niche: "",
  followers_current: null,
  avg_views: null,
  avg_engagement: null,
  posting_frequency: null,
  notes: "",
};

type FilterState = {
  platform: string;
  format: string;
  topic: string;
  campaign: string;
  from: string;
  to: string;
};

const initialFilters: FilterState = {
  platform: "all",
  format: "all",
  topic: "all",
  campaign: "all",
  from: "",
  to: "",
};

function normalizeRawRows(rows: RawRecord[]): RawRecord[] {
  return rows.map((row) => {
    const out: RawRecord = {};
    Object.entries(row).forEach(([k, v]) => {
      out[normalizeKey(k)] = v;
    });
    return out;
  });
}

function unique(items: string[]): string[] {
  return [...new Set(items.filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

function parseLinks(input: string) {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((url) => {
      const lower = url.toLowerCase();
      let platform: Platform = "unknown";
      if (lower.includes("instagram")) platform = "instagram";
      if (lower.includes("tiktok")) platform = "tiktok";
      if (lower.includes("youtube") || lower.includes("youtu.be")) platform = "youtube";
      if (lower.includes("facebook")) platform = "facebook";
      return { url, platform };
    });
}

function parseBenchmarkNotes(input: string): BenchmarkNote[] {
  return input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, idx) => {
      const [account = `note-${idx + 1}`, platform = "instagram", note = line, niche = ""] = line.split("|");
      return {
        account: account.trim(),
        platform: (platform.trim().toLowerCase() as Platform) || "instagram",
        note: note.trim(),
        niche: niche.trim() || undefined,
      };
    });
}

function numberInput(value: string): number | null {
  if (!value.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function aggregateKpis(
  ranked: RankedContent[],
  aggregationMode: "median" | "average"
) {
  if (aggregationMode === "median") return computeKpis(ranked, []);

  const pick = (values: Array<number | null>) => {
    const valid = values.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
    if (!valid.length) return null;
    return valid.reduce((a, b) => a + b, 0) / valid.length;
  };

  return {
    total_engagements: ranked.reduce((acc, r) => acc + r.metrics.total_engagements, 0),
    engagement_rate_by_reach: pick(ranked.map((r) => r.metrics.engagement_rate_by_reach)),
    engagement_rate_by_followers: pick(ranked.map((r) => r.metrics.engagement_rate_by_followers)),
    save_rate: pick(ranked.map((r) => r.metrics.save_rate)),
    share_rate: pick(ranked.map((r) => r.metrics.share_rate)),
    comment_rate: pick(ranked.map((r) => r.metrics.comment_rate)),
    ctr: pick(ranked.map((r) => r.metrics.ctr)),
    retention_rate: pick(ranked.map((r) => r.metrics.retention_rate)),
    follower_growth_rate: null,
    posting_frequency: null,
  };
}

export function DashboardApp() {
  const [rawRows, setRawRows] = useState<RawRecord[]>([]);
  const [mappingOverride, setMappingOverride] = useState<MappingOverride>({});
  const [pastedTable, setPastedTable] = useState("");
  const [linkInput, setLinkInput] = useState("");
  const [benchmarks, setBenchmarks] = useState<BenchmarkAccount[]>([]);
  const [benchmarkDraft, setBenchmarkDraft] = useState<BenchmarkAccount>(emptyBenchmark);
  const [benchmarkNotesText, setBenchmarkNotesText] = useState("");
  const [filters, setFilters] = useState<FilterState>(initialFilters);
  const [status, setStatus] = useState("Upload structured data and click Analyze account to generate insights.");
  const [aggregationMode, setAggregationMode] = useState<"median" | "average">("median");
  const [analysisState, setAnalysisState] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisOutput | null>(null);
  const [analyzedSignature, setAnalyzedSignature] = useState<string | null>(null);

  const autoMapping = useMemo(() => inferMapping(rawRows.length ? Object.keys(rawRows[0]) : []), [rawRows]);

  const filteredRows = useMemo(() => {
    const map = { ...autoMapping, ...mappingOverride };
    const get = (row: RawRecord, field: string) => {
      const key = map[field] || field;
      return String(row[key] || "");
    };

    return rawRows.filter((row) => {
      if (filters.platform !== "all") {
        const value = get(row, "platform").toLowerCase();
        if (value !== filters.platform) return false;
      }

      if (filters.format !== "all") {
        const value = get(row, "format").toLowerCase();
        if (value !== filters.format) return false;
      }

      if (filters.topic !== "all") {
        const value = get(row, "topic").toLowerCase();
        if (value !== filters.topic) return false;
      }

      if (filters.campaign !== "all") {
        const value = get(row, "campaign_name").toLowerCase();
        if (value !== filters.campaign) return false;
      }

      const dateRaw = get(row, "publish_date");
      const date = toDateString(dateRaw);

      if (filters.from && (!date || date < filters.from)) return false;
      if (filters.to && (!date || date > filters.to)) return false;
      return true;
    });
  }, [rawRows, autoMapping, mappingOverride, filters]);

  const links = useMemo(() => parseLinks(linkInput), [linkInput]);
  const benchmarkNotes = useMemo(() => parseBenchmarkNotes(benchmarkNotesText), [benchmarkNotesText]);

  const analysisSignature = useMemo(
    () => JSON.stringify({ filteredRows, mappingOverride, links, benchmarks, benchmarkNotes, aggregationMode }),
    [filteredRows, mappingOverride, links, benchmarks, benchmarkNotes, aggregationMode]
  );

  const analysisIsStale = analyzedSignature !== null && analyzedSignature !== analysisSignature;

  const options = useMemo(() => {
    const map = { ...autoMapping, ...mappingOverride };
    const get = (row: RawRecord, field: string) => {
      const key = map[field] || field;
      return String(row[key] || "");
    };

    return {
      platform: unique(filteredRows.map((row) => get(row, "platform").toLowerCase())),
      format: unique(filteredRows.map((row) => get(row, "format").toLowerCase())),
      topic: unique(filteredRows.map((row) => get(row, "topic").toLowerCase())),
      campaign: unique(filteredRows.map((row) => get(row, "campaign_name").toLowerCase())),
    };
  }, [filteredRows, autoMapping, mappingOverride]);

  const runCurrentAnalysis = async () => {
    if (!rawRows.length) {
      setAnalysisState("error");
      setAnalysisError("No structured data available. Upload or paste tabular data before analyzing.");
      setStatus("No structured data to analyze.");
      return;
    }

    if (!filteredRows.length) {
      setAnalysisState("error");
      setAnalysisError("Current filters removed all rows. Reset filters or change the date range.");
      setStatus("No rows match current filters.");
      return;
    }

    setAnalysisState("loading");
    setAnalysisError(null);
    setStatus("Analyzing account data...");

    try {
      await new Promise((resolve) => setTimeout(resolve, 150));
      const base = runAnalysis({
        rows: filteredRows,
        mappingOverride,
        links,
        benchmarks,
        benchmarkNotes,
      });

      const adjustedKpis = aggregateKpis(base.contentWithMetrics, aggregationMode);
      const benchmarkTable = buildBenchmarkTable(adjustedKpis, base.normalized);
      const report = buildReportSections(base.normalized, adjustedKpis, base.contentWithMetrics, benchmarkTable);

      setAnalysisResult({
        ...base,
        kpis: adjustedKpis,
        benchmarkTable,
        report,
        rankedTop5: base.contentWithMetrics.slice(0, 5),
      });
      setAnalyzedSignature(analysisSignature);
      setAnalysisState("success");
      setStatus(`Analysis complete. Processed ${filteredRows.length} structured rows.`);
    } catch (error) {
      setAnalysisState("error");
      setAnalysisError(error instanceof Error ? error.message : "Unable to analyze current dataset.");
      setStatus("Analysis failed.");
    }
  };

  const applyPastedTable = () => {
    const parsed = parsePastedTable(pastedTable);
    if (!parsed.length) {
      setStatus("No se detectaron filas válidas en tabla pegada.");
      return;
    }
    setRawRows(normalizeRawRows(parsed));
    setFilters(initialFilters);
    setAnalysisState("idle");
    setAnalysisResult(null);
    setAnalysisError(null);
    setAnalyzedSignature(null);
    setStatus(`Imported ${parsed.length} rows from pasted table.`);
  };

  const loadSample = () => {
    setRawRows(sampleRows);
    setBenchmarks(sampleBenchmarks);
    setLinkInput(sampleLinks.map((l) => l.url).join("\n"));
    setBenchmarkNotesText(
      sampleBenchmarkNotes.map((n) => `${n.account}|${n.platform}|${n.note}|${n.niche || ""}`).join("\n")
    );
    setMappingOverride({});
    setFilters(initialFilters);
    setAnalysisState("idle");
    setAnalysisError(null);
    setAnalysisResult(null);
    setAnalyzedSignature(null);
    setStatus("Sample data loaded.");
  };

  const onFileUpload = async (file: File) => {
    try {
      const parsed = await parseTabularFile(file);
      if (!parsed.length) {
        setStatus("Uploaded file has no rows.");
        return;
      }
      setRawRows(normalizeRawRows(parsed));
      setFilters(initialFilters);
      setAnalysisState("idle");
      setAnalysisResult(null);
      setAnalysisError(null);
      setAnalyzedSignature(null);
      setStatus(`Loaded ${parsed.length} rows from ${file.name}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to parse file.");
    }
  };

  const onBenchmarkFileUpload = async (file: File) => {
    try {
      const parsed = await parseTabularFile(file);
      if (!parsed.length) {
        setStatus("Benchmark file has no rows.");
        return;
      }
      const normalized = normalizeBenchmarkRows(normalizeRawRows(parsed), mappingOverride);
      if (!normalized.length) {
        setStatus("Benchmark rows loaded, but no valid benchmark handles/urls found.");
        return;
      }
      setBenchmarks(normalized);
      setStatus(`Loaded ${normalized.length} benchmark rows from ${file.name}.`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Unable to parse benchmark file.");
    }
  };

  const addBenchmark = () => {
    if (!benchmarkDraft.benchmark_name || !benchmarkDraft.handle_or_url) {
      setStatus("Benchmark name and handle/url are required.");
      return;
    }
    setBenchmarks((prev) => [...prev, benchmarkDraft]);
    setBenchmarkDraft(emptyBenchmark);
    setStatus("Benchmark account added.");
  };

  const fairnessNotes = useMemo(() => {
    if (!analysisResult) return [];
    return analysisResult.normalized.benchmarks.map((b) => {
      const caveats: string[] = [];
      if (!b.niche) caveats.push("niche not provided");
      if (!b.followers_current) caveats.push("account size missing");
      if (!b.posting_frequency) caveats.push("posting cadence missing");
      return caveats.length
        ? `${b.handle_or_url}: fair-comparison caveat -> ${caveats.join(", ")}`
        : `${b.handle_or_url}: comparable benchmark inputs provided.`;
    });
  }, [analysisResult]);

  const dateRangeHint = useMemo(() => {
    const map = { ...autoMapping, ...mappingOverride };
    const key = map.publish_date || "publish_date";
    const dates = filteredRows
      .map((row) => toDateString(String(row[key] || "")))
      .filter((d): d is string => Boolean(d))
      .sort();
    if (!dates.length) return "No dated content in current dataset.";
    return `Available date range: ${fmtDate(dates[0])} → ${fmtDate(dates[dates.length - 1])}`;
  }, [filteredRows, autoMapping, mappingOverride]);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100">
      <div className="mx-auto max-w-[1400px] p-4 md:p-6">
        <div className="mb-6 grid gap-4 rounded-3xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">digilab-social-intel Dashboard</h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Strategic social intelligence report engine for Instagram, TikTok, YouTube, and Facebook.
            </p>
          </div>
          <div className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
            {analysisResult ? analysisResult.inputModes.join(" · ") : "Awaiting analysis"}
          </div>
        </div>

        <div className="grid gap-4 xl:grid-cols-[340px_1fr]">
          <aside className="space-y-4">
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="mb-3 text-sm font-semibold">Inputs</h2>
              <label className="text-xs font-medium text-zinc-500">Upload CSV/Excel</label>
              <input
                type="file"
                accept=".csv,.tsv,.xlsx"
                className="mt-1 block w-full rounded-lg border border-zinc-300 bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onFileUpload(file);
                }}
              />

              <label className="mt-3 block text-xs font-medium text-zinc-500">Paste Google Sheets table</label>
              <textarea
                className="mt-1 h-24 w-full rounded-lg border border-zinc-300 bg-white p-2 font-mono text-xs dark:border-zinc-700 dark:bg-zinc-950"
                placeholder="Paste table with headers (tab or csv)"
                value={pastedTable}
                onChange={(e) => setPastedTable(e.target.value)}
              />
              <button
                type="button"
                onClick={applyPastedTable}
                className="mt-2 w-full rounded-lg bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-200"
              >
                Import pasted table
              </button>

              <label className="mt-3 block text-xs font-medium text-zinc-500">Optional social links</label>
              <textarea
                className="mt-1 h-16 w-full rounded-lg border border-zinc-300 bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                placeholder="One URL per line"
              />

              <button
                type="button"
                onClick={() => void runCurrentAnalysis()}
                className="mt-3 w-full rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-500"
              >
                Analyze account
              </button>

              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={loadSample}
                  className="flex-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-900/20 dark:text-amber-300"
                >
                  Load sample (optional)
                </button>
                <button
                  type="button"
                  onClick={() => setFilters(initialFilters)}
                  className="flex-1 rounded-lg border border-zinc-300 px-3 py-2 text-xs font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                >
                  Reset filters
                </button>
              </div>

              <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">{status}</p>
              {analysisIsStale && analysisResult && (
                <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-xs text-amber-700 dark:border-amber-900 dark:bg-amber-900/20 dark:text-amber-300">
                  Inputs changed since last run. Click Analyze account to refresh results.
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="mb-3 text-sm font-semibold">Filters</h2>
              <p className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">{dateRangeHint}</p>

              <div className="grid gap-2">
                <select
                  value={filters.platform}
                  onChange={(e) => setFilters((p) => ({ ...p, platform: e.target.value }))}
                  className="rounded-lg border border-zinc-300 bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="all">All platforms</option>
                  {options.platform.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                <select
                  value={filters.format}
                  onChange={(e) => setFilters((p) => ({ ...p, format: e.target.value }))}
                  className="rounded-lg border border-zinc-300 bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="all">All formats</option>
                  {options.format.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                <select
                  value={filters.topic}
                  onChange={(e) => setFilters((p) => ({ ...p, topic: e.target.value }))}
                  className="rounded-lg border border-zinc-300 bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="all">All topics</option>
                  {options.topic.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                <select
                  value={filters.campaign}
                  onChange={(e) => setFilters((p) => ({ ...p, campaign: e.target.value }))}
                  className="rounded-lg border border-zinc-300 bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                >
                  <option value="all">All campaigns</option>
                  {options.campaign.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={filters.from}
                  onChange={(e) => setFilters((p) => ({ ...p, from: e.target.value }))}
                  className="rounded-lg border border-zinc-300 bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                />
                <input
                  type="date"
                  value={filters.to}
                  onChange={(e) => setFilters((p) => ({ ...p, to: e.target.value }))}
                  className="rounded-lg border border-zinc-300 bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                />
              </div>

              <div className="mt-3 flex items-center justify-between rounded-lg border border-zinc-200 px-3 py-2 text-xs dark:border-zinc-700">
                <span>KPI mode</span>
                <select
                  value={aggregationMode}
                  onChange={(e) => setAggregationMode(e.target.value as "median" | "average")}
                  className="rounded border border-zinc-300 bg-white px-2 py-1 dark:border-zinc-700 dark:bg-zinc-900"
                >
                  <option value="median">Median</option>
                  <option value="average">Average</option>
                </select>
              </div>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="mb-3 text-sm font-semibold">Benchmark Add-on</h2>
              <label className="text-xs font-medium text-zinc-500">Optional benchmark CSV/XLSX upload</label>
              <input
                type="file"
                accept=".csv,.tsv,.xlsx"
                className="mt-1 mb-3 block w-full rounded-lg border border-zinc-300 bg-white p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void onBenchmarkFileUpload(file);
                }}
              />

              <div className="grid gap-2">
                <input
                  value={benchmarkDraft.benchmark_name}
                  onChange={(e) => setBenchmarkDraft((p) => ({ ...p, benchmark_name: e.target.value }))}
                  placeholder="Benchmark name"
                  className="rounded-lg border border-zinc-300 p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                />
                <input
                  value={benchmarkDraft.handle_or_url}
                  onChange={(e) => setBenchmarkDraft((p) => ({ ...p, handle_or_url: e.target.value }))}
                  placeholder="@handle or URL"
                  className="rounded-lg border border-zinc-300 p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                />
                <input
                  value={benchmarkDraft.niche || ""}
                  onChange={(e) => setBenchmarkDraft((p) => ({ ...p, niche: e.target.value }))}
                  placeholder="Niche"
                  className="rounded-lg border border-zinc-300 p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                />
                <input
                  value={benchmarkDraft.followers_current ?? ""}
                  onChange={(e) =>
                    setBenchmarkDraft((p) => ({ ...p, followers_current: numberInput(e.target.value) }))
                  }
                  placeholder="Followers current"
                  className="rounded-lg border border-zinc-300 p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                />
                <input
                  value={benchmarkDraft.avg_engagement ?? ""}
                  onChange={(e) =>
                    setBenchmarkDraft((p) => ({ ...p, avg_engagement: numberInput(e.target.value) }))
                  }
                  placeholder="Avg engagement rate (decimal, e.g. 0.014)"
                  className="rounded-lg border border-zinc-300 p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                />
                <button
                  type="button"
                  onClick={addBenchmark}
                  className="rounded-lg bg-zinc-900 px-3 py-2 text-xs font-semibold text-white hover:bg-zinc-800 dark:bg-zinc-100 dark:text-zinc-900"
                >
                  Add benchmark
                </button>
              </div>

              <textarea
                className="mt-3 h-20 w-full rounded-lg border border-zinc-300 p-2 text-xs dark:border-zinc-700 dark:bg-zinc-950"
                value={benchmarkNotesText}
                onChange={(e) => setBenchmarkNotesText(e.target.value)}
                placeholder="account|platform|note|niche"
              />
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h2 className="mb-3 text-sm font-semibold">Column Mapper (optional)</h2>
              <p className="mb-2 text-xs text-zinc-500 dark:text-zinc-400">
                Override auto mapping when uploaded headers differ from expected schema.
              </p>
              <div className="max-h-56 space-y-2 overflow-auto pr-1">
                {contentFields.slice(0, 14).map((field) => (
                  <div key={field} className="grid grid-cols-[1fr_1fr] items-center gap-2 text-xs">
                    <span className="text-zinc-600 dark:text-zinc-300">{field}</span>
                    <input
                      value={mappingOverride[field] || autoMapping[field] || ""}
                      onChange={(e) =>
                        setMappingOverride((prev) => ({
                          ...prev,
                          [field]: normalizeKey(e.target.value),
                        }))
                      }
                      placeholder={autoMapping[field] || "header_name"}
                      className="rounded border border-zinc-300 p-1.5 dark:border-zinc-700 dark:bg-zinc-950"
                    />
                  </div>
                ))}
              </div>
            </section>
          </aside>

          <main className="space-y-4">
            {analysisState === "idle" && (
              <section className="rounded-2xl border border-zinc-200 bg-white p-6 text-sm text-zinc-600 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300">
                No analysis yet. Upload structured data, optionally add links/benchmarks, then click <strong>Analyze account</strong>.
              </section>
            )}
            {analysisState === "loading" && (
              <section className="rounded-2xl border border-blue-200 bg-blue-50 p-6 text-sm text-blue-700 shadow-sm dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
                Running analysis on structured data...
              </section>
            )}
            {analysisState === "error" && (
              <section className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 shadow-sm dark:border-red-900 dark:bg-red-950/30 dark:text-red-200">
                {analysisError || "Unable to analyze the current input."}
              </section>
            )}
            {analysisState === "success" && analysisResult && (
            <>
            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900 print:shadow-none">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Executive Summary</h2>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => analysisResult && exportSummaryJson(analysisResult)}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    Export JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => analysisResult && exportKpiCsv(analysisResult)}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    Export KPI CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => analysisResult && exportTopContentCsv(analysisResult)}
                    className="rounded-lg border border-zinc-300 px-3 py-1.5 text-xs font-semibold hover:bg-zinc-50 dark:border-zinc-700 dark:hover:bg-zinc-800"
                  >
                    Export Top Content
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-zinc-900 hover:bg-amber-400"
                  >
                    Print report
                  </button>
                </div>
              </div>
              <ul className="space-y-1 text-sm text-zinc-700 dark:text-zinc-300">
                {analysisResult.report.executiveSummary.map((item) => (
                  <li key={item}>• {item}</li>
                ))}
              </ul>
            </section>

            <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
              {[
                ["Total engagements", fmtNumber(analysisResult.kpis.total_engagements)],
                ["ER by reach", fmtPercent(analysisResult.kpis.engagement_rate_by_reach)],
                ["ER by followers", fmtPercent(analysisResult.kpis.engagement_rate_by_followers)],
                ["Save rate", fmtPercent(analysisResult.kpis.save_rate)],
                ["Share rate", fmtPercent(analysisResult.kpis.share_rate)],
                ["Comment rate", fmtPercent(analysisResult.kpis.comment_rate)],
                ["CTR", fmtPercent(analysisResult.kpis.ctr)],
                ["Retention", fmtPercent(analysisResult.kpis.retention_rate)],
                ["Follower growth", fmtPercent(analysisResult.kpis.follower_growth_rate)],
                ["Posting frequency/day", analysisResult.kpis.posting_frequency ? analysisResult.kpis.posting_frequency.toFixed(2) : "N/D"],
              ].map(([label, value]) => (
                <article
                  key={label}
                  className="rounded-2xl border border-zinc-200 bg-white p-3 shadow-sm dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div className="text-xs uppercase tracking-wide text-zinc-500">{label}</div>
                  <div className="mt-1 text-lg font-semibold">{value}</div>
                </article>
              ))}
            </section>

            <TrendChart points={analysisResult.trends} />

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h3 className="mb-3 text-base font-semibold">Content Performance Snapshot</h3>
              <div className="overflow-auto">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                    <tr>
                      <th className="px-3 py-2">Theme</th>
                      <th className="px-3 py-2">Platform</th>
                      <th className="px-3 py-2">Format</th>
                      <th className="px-3 py-2">Core metric win</th>
                      <th className="px-3 py-2">Weakness</th>
                      <th className="px-3 py-2">Keep / Fix / Scale</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysisResult.report.contentSnapshot.map((row, idx) => (
                      <tr key={`${row.content_theme}-${idx}`} className="border-b border-zinc-200 dark:border-zinc-800">
                        <td className="px-3 py-2">{row.content_theme}</td>
                        <td className="px-3 py-2">{row.platform}</td>
                        <td className="px-3 py-2">{row.format}</td>
                        <td className="px-3 py-2">{row.core_metric_win}</td>
                        <td className="px-3 py-2">{row.weakness}</td>
                        <td className="px-3 py-2">
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 font-semibold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
                            {row.decision}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h3 className="mb-3 text-base font-semibold">Top 3 Content Breakdown</h3>
              <div className="grid gap-3 md:grid-cols-3">
                {analysisResult.report.top3Breakdown.map((item, idx) => (
                  <article
                    key={`${item.title}-${idx}`}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-950"
                  >
                    <div className="mb-1 text-xs uppercase tracking-wide text-zinc-500">Top {idx + 1}</div>
                    <h4 className="text-sm font-semibold">
                      {item.url ? (
                        <a href={item.url} target="_blank" rel="noreferrer" className="hover:underline">
                          {item.title}
                        </a>
                      ) : (
                        item.title
                      )}
                    </h4>
                    <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-300">
                      <strong>Why:</strong> {item.whyLikelyWorked}
                    </p>
                    <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-300">
                      <strong>Signals:</strong> {item.strongestSignals}
                    </p>
                    <p className="mt-2 text-xs text-zinc-600 dark:text-zinc-300">
                      <strong>Replicate:</strong> {item.replicateNext}
                    </p>
                  </article>
                ))}
              </div>
            </section>

            <section className="grid gap-4 lg:grid-cols-2">
              <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="mb-3 text-base font-semibold">Benchmark · Quantitative</h3>
                <div className="overflow-auto">
                  <table className="min-w-full text-left text-xs">
                    <thead className="bg-zinc-100 dark:bg-zinc-800">
                      <tr>
                        <th className="px-3 py-2">Metric</th>
                        <th className="px-3 py-2">Account</th>
                        <th className="px-3 py-2">Peer</th>
                        <th className="px-3 py-2">Gap</th>
                        <th className="px-3 py-2">Meaning</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analysisResult.benchmarkTable.map((row) => (
                        <tr key={row.metric} className="border-b border-zinc-200 dark:border-zinc-800">
                          <td className="px-3 py-2">{row.metric}</td>
                          <td className="px-3 py-2">{row.account_value === null ? "N/D" : row.account_value.toFixed(4)}</td>
                          <td className="px-3 py-2">{row.peer_value === null ? "N/D" : row.peer_value.toFixed(4)}</td>
                          <td className="px-3 py-2">{row.gap === null ? "N/D" : row.gap.toFixed(4)}</td>
                          <td className="px-3 py-2">{row.meaning}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>

              <article className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
                <h3 className="mb-3 text-base font-semibold">Benchmark · Qualitative</h3>
                <ul className="space-y-2 text-xs text-zinc-700 dark:text-zinc-300">
                  {fairnessNotes.map((note) => (
                    <li key={note}>• {note}</li>
                  ))}
                </ul>
                {!!analysisResult.normalized.benchmarkNotes.length && (
                  <div className="mt-3 rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-950">
                    <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-500">User qualitative notes</div>
                    <ul className="space-y-1 text-xs">
                      {analysisResult.normalized.benchmarkNotes.map((n, idx) => (
                        <li key={`${n.account}-${idx}`}>• {n.account}: {n.note}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h3 className="mb-3 text-base font-semibold">Insights & Diagnosis</h3>
              <div className="grid gap-3 md:grid-cols-3">
                <article className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs dark:border-blue-900 dark:bg-blue-950/30">
                  <div className="mb-2 inline-block rounded-full bg-blue-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-900 dark:bg-blue-900 dark:text-blue-100">
                    Quantitative analysis
                  </div>
                  <ul className="space-y-1">
                    {analysisResult.report.quantitativeInsights.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </article>
                <article className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs dark:border-emerald-900 dark:bg-emerald-950/30">
                  <div className="mb-2 inline-block rounded-full bg-emerald-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-900 dark:bg-emerald-900 dark:text-emerald-100">
                    Qualitative observation
                  </div>
                  <ul className="space-y-1">
                    {analysisResult.report.qualitativeObservations.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </article>
                <article className="rounded-xl border border-purple-200 bg-purple-50 p-3 text-xs dark:border-purple-900 dark:bg-purple-950/30">
                  <div className="mb-2 inline-block rounded-full bg-purple-200 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-purple-900 dark:bg-purple-900 dark:text-purple-100">
                    Inference
                  </div>
                  <ul className="space-y-1">
                    {analysisResult.report.inferences.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </article>
              </div>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h3 className="mb-3 text-base font-semibold">30-Day Action Plan</h3>
              <div className="overflow-auto">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-zinc-100 dark:bg-zinc-800">
                    <tr>
                      <th className="px-3 py-2">Priority</th>
                      <th className="px-3 py-2">Action</th>
                      <th className="px-3 py-2">Why this matters</th>
                      <th className="px-3 py-2">Owner</th>
                      <th className="px-3 py-2">Time horizon</th>
                      <th className="px-3 py-2">Expected impact</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysisResult.report.actionPlan.map((row, idx) => (
                      <tr key={`${row.priority}-${idx}`} className="border-b border-zinc-200 dark:border-zinc-800">
                        <td className="px-3 py-2 font-semibold">{row.priority}</td>
                        <td className="px-3 py-2">{row.action}</td>
                        <td className="px-3 py-2">{row.why}</td>
                        <td className="px-3 py-2">{row.owner}</td>
                        <td className="px-3 py-2">{row.horizon}</td>
                        <td className="px-3 py-2">{row.impact}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h3 className="mb-3 text-base font-semibold">Data Gaps & Caveats</h3>
              {!analysisResult.report.dataGaps.length ? (
                <p className="text-sm text-zinc-600 dark:text-zinc-300">No critical gaps detected for current filtered scope.</p>
              ) : (
                <ul className="space-y-1 text-sm text-zinc-700 dark:text-zinc-300">
                  {analysisResult.report.dataGaps.map((gap) => (
                    <li key={gap}>• {gap}</li>
                  ))}
                </ul>
              )}
              <p className="mt-3 text-xs text-zinc-500 dark:text-zinc-400">
                Structured datasets are treated as source of truth. Public links are supplemental only. Hidden/private analytics are never fabricated.
              </p>
            </section>

            <section className="rounded-2xl border border-zinc-200 bg-white p-4 shadow-sm dark:border-zinc-800 dark:bg-zinc-900">
              <h3 className="mb-3 text-base font-semibold">Top 5 Content Ranking</h3>
              <div className="overflow-auto">
                <table className="min-w-full text-left text-xs">
                  <thead className="bg-zinc-100 dark:bg-zinc-800">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Content</th>
                      <th className="px-3 py-2">Platform</th>
                      <th className="px-3 py-2">Publish date</th>
                      <th className="px-3 py-2">Perf. index</th>
                      <th className="px-3 py-2">Total engagements</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analysisResult.rankedTop5.map((item, idx) => (
                      <tr key={item.content_id} className="border-b border-zinc-200 dark:border-zinc-800">
                        <td className="px-3 py-2">{idx + 1}</td>
                        <td className="px-3 py-2">
                          {item.content_url ? (
                            <a className="underline" href={item.content_url} target="_blank" rel="noreferrer">
                              {item.content_title || item.content_id}
                            </a>
                          ) : (
                            item.content_title || item.content_id
                          )}
                        </td>
                        <td className="px-3 py-2">{item.platform}</td>
                        <td className="px-3 py-2">{fmtDate(item.publish_date)}</td>
                        <td className="px-3 py-2">{item.metrics.performance_index?.toFixed(3) || "N/D"}</td>
                        <td className="px-3 py-2">{fmtNumber(item.metrics.total_engagements)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            </>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
