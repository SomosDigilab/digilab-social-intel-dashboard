import type {
  AccountRow,
  BenchmarkAccount,
  InputMode,
  LinkInput,
  NormalizedData,
  Platform,
  RawRecord,
} from "@/types/social";
import type { ContentRow } from "@/types/social";
import { aliasMap } from "@/lib/schema";

export function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, "_");
}

export function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(String(value).replace(/,/g, ""));
  return Number.isFinite(num) ? num : null;
}

export function toDateString(value: unknown): string | undefined {
  if (value === null || value === undefined || value === "") return undefined;

  let d: Date;
  if (typeof value === "number") {
    if (value > 20000 && value < 100000) {
      // Excel serial date (days since 1899-12-30)
      const excelEpoch = Date.UTC(1899, 11, 30);
      d = new Date(excelEpoch + Math.round(value) * 86400000);
    } else if (value > 1000000000) {
      // Unix timestamp (seconds or milliseconds)
      d = new Date(value > 1000000000000 ? value : value * 1000);
    } else {
      d = new Date(String(value));
    }
  } else {
    const text = String(value).trim();
    if (!text) return undefined;
    d = new Date(text);
  }

  if (Number.isNaN(d.getTime())) return undefined;
  return d.toISOString().slice(0, 10);
}

export function detectPlatformFromUrl(url?: string): Platform {
  const lower = String(url || "").toLowerCase();
  if (lower.includes("instagram.com")) return "instagram";
  if (lower.includes("tiktok.com")) return "tiktok";
  if (lower.includes("youtube.com") || lower.includes("youtu.be")) return "youtube";
  if (lower.includes("facebook.com") || lower.includes("fb.com")) return "facebook";
  return "unknown";
}

export function normalizePlatform(value: unknown, fallbackUrl?: string): Platform {
  const txt = String(value || "").toLowerCase().trim();
  if (["instagram", "ig"].includes(txt)) return "instagram";
  if (["tiktok", "tt"].includes(txt)) return "tiktok";
  if (["youtube", "yt"].includes(txt)) return "youtube";
  if (["facebook", "fb"].includes(txt)) return "facebook";
  return detectPlatformFromUrl(fallbackUrl);
}

export function parsePastedTable(input: string): RawRecord[] {
  const lines = input
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const delimiter = lines[0].includes("\t") ? "\t" : ",";
  const headers = splitLine(lines[0], delimiter).map(normalizeKey);

  return lines.slice(1).map((line) => {
    const cells = splitLine(line, delimiter);
    const row: RawRecord = {};
    headers.forEach((header, index) => {
      row[header] = cells[index] ?? "";
    });
    return row;
  });
}

function splitLine(line: string, delimiter: string): string[] {
  if (delimiter === "\t") return line.split("\t").map((v) => v.trim());

  const values: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    const next = line[i + 1];
    if (char === '"' && inQuotes && next === '"') {
      current += '"';
      i += 1;
      continue;
    }
    if (char === '"') {
      inQuotes = !inQuotes;
      continue;
    }
    if (char === delimiter && !inQuotes) {
      values.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  values.push(current.trim());
  return values;
}

export type MappingOverride = Record<string, string>;

export function inferMapping(headers: string[]): MappingOverride {
  const normalizedHeaders = headers.map(normalizeKey);
  const mapping: MappingOverride = {};
  Object.entries(aliasMap).forEach(([target, aliases]) => {
    const found = normalizedHeaders.find((h) => aliases.map(normalizeKey).includes(h));
    if (found) mapping[target] = found;
  });
  return mapping;
}

function getMapped(row: RawRecord, field: string, map: MappingOverride): unknown {
  const source = map[field] || field;
  return row[source] ?? row[normalizeKey(source)] ?? row[field];
}

function toContentRow(row: RawRecord, map: MappingOverride, index: number): ContentRow {
  const contentUrl = String(getMapped(row, "content_url", map) || "");
  const profileUrl = String(getMapped(row, "profile_url", map) || "");
  const platformRaw = getMapped(row, "platform", map);
  const accountHandle =
    String(getMapped(row, "account_handle", map) || "").trim() ||
    extractHandleFromUrl(contentUrl) ||
    extractHandleFromUrl(profileUrl) ||
    "@unknown";

  return {
    content_id: String(getMapped(row, "content_id", map) || `content-${index + 1}`),
    account_handle: accountHandle,
    platform: normalizePlatform(platformRaw, contentUrl || profileUrl),
    content_url: contentUrl || undefined,
    content_title: String(getMapped(row, "content_title", map) || "") || undefined,
    content_type: String(getMapped(row, "content_type", map) || "") || undefined,
    format: String(getMapped(row, "format", map) || "") || undefined,
    publish_date: toDateString(getMapped(row, "publish_date", map)),
    campaign_name: String(getMapped(row, "campaign_name", map) || "") || undefined,
    topic: String(getMapped(row, "topic", map) || "") || undefined,
    objective: String(getMapped(row, "objective", map) || "") || undefined,
    impressions: toNumber(getMapped(row, "impressions", map)),
    reach: toNumber(getMapped(row, "reach", map)),
    views: toNumber(getMapped(row, "views", map)),
    watch_time_seconds: toNumber(getMapped(row, "watch_time_seconds", map)),
    avg_watch_time_seconds: toNumber(getMapped(row, "avg_watch_time_seconds", map)),
    retention_rate: toNumber(getMapped(row, "retention_rate", map)),
    completion_rate: toNumber(getMapped(row, "completion_rate", map)),
    likes: toNumber(getMapped(row, "likes", map)),
    comments: toNumber(getMapped(row, "comments", map)),
    shares: toNumber(getMapped(row, "shares", map)),
    saves: toNumber(getMapped(row, "saves", map)),
    clicks: toNumber(getMapped(row, "clicks", map)),
    followers_gained: toNumber(getMapped(row, "followers_gained", map)),
    followers_lost: toNumber(getMapped(row, "followers_lost", map)),
    spend: toNumber(getMapped(row, "spend", map)),
  };
}

function deriveAccounts(content: ContentRow[], rows: RawRecord[], map: MappingOverride): AccountRow[] {
  const byHandle = new Map<string, AccountRow>();

  content.forEach((c) => {
    if (!byHandle.has(c.account_handle)) {
      byHandle.set(c.account_handle, {
        platform: c.platform,
        account_handle: c.account_handle,
        account_name: c.account_handle,
        total_posts: 0,
        total_videos: 0,
      });
    }
    const current = byHandle.get(c.account_handle)!;
    current.total_posts = (current.total_posts || 0) + 1;
    if ((c.format || "").toLowerCase().includes("video") || (c.format || "").toLowerCase().includes("reel")) {
      current.total_videos = (current.total_videos || 0) + 1;
    }

    current.impressions_total = (current.impressions_total || 0) + (c.impressions || 0);
    current.accounts_reached = (current.accounts_reached || 0) + (c.reach || 0);
  });

  rows.forEach((row) => {
    const handle = String(getMapped(row, "account_handle", map) || "").trim();
    if (!handle || !byHandle.has(handle)) return;
    const account = byHandle.get(handle)!;

    account.brand_name = String(getMapped(row, "brand_name", map) || "") || account.brand_name;
    account.account_name = String(getMapped(row, "account_name", map) || "") || account.account_name;
    account.profile_url = String(getMapped(row, "profile_url", map) || "") || account.profile_url;
    account.niche = String(getMapped(row, "niche", map) || "") || account.niche;
    account.period_start = toDateString(getMapped(row, "period_start", map)) || account.period_start;
    account.period_end = toDateString(getMapped(row, "period_end", map)) || account.period_end;

    account.followers_start = toNumber(getMapped(row, "followers_start", map)) ?? account.followers_start;
    account.followers_end = toNumber(getMapped(row, "followers_end", map)) ?? account.followers_end;
    account.followers_current = toNumber(getMapped(row, "followers_current", map)) ?? account.followers_current;
    account.profile_visits = toNumber(getMapped(row, "profile_visits", map)) ?? account.profile_visits;
    account.website_clicks = toNumber(getMapped(row, "website_clicks", map)) ?? account.website_clicks;
  });

  return Array.from(byHandle.values());
}

function extractHandleFromUrl(url?: string): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const part = u.pathname.split("/").filter(Boolean)[0];
    if (!part) return null;
    return part.startsWith("@") ? part : `@${part}`;
  } catch {
    return null;
  }
}

export function normalizeRows(
  rows: RawRecord[],
  opts?: {
    mappingOverride?: MappingOverride;
    links?: LinkInput[];
    benchmarks?: BenchmarkAccount[];
    benchmarkNotes?: { account: string; platform: Platform; note: string; niche?: string }[];
  }
): NormalizedData {
  const headers = rows.length ? Object.keys(rows[0]).map(normalizeKey) : [];
  const inferred = inferMapping(headers);
  const map: MappingOverride = { ...inferred, ...(opts?.mappingOverride || {}) };

  const content = rows.map((row, index) => toContentRow(row, map, index));
  const accounts = deriveAccounts(content, rows, map);

  return {
    accounts,
    content,
    benchmarks: opts?.benchmarks || [],
    links: opts?.links || [],
    benchmarkNotes: opts?.benchmarkNotes || [],
  };
}

export function normalizeBenchmarkRows(
  rows: RawRecord[],
  mappingOverride?: MappingOverride
): BenchmarkAccount[] {
  const headers = rows.length ? Object.keys(rows[0]).map(normalizeKey) : [];
  const inferred = inferMapping(headers);
  const map: MappingOverride = { ...inferred, ...(mappingOverride || {}) };

  return rows
    .map((row, index) => {
      const handleOrUrl = String(getMapped(row, "handle_or_url", map) || "").trim();
      const fallbackUrl = String(getMapped(row, "url", map) || handleOrUrl || "");

      const benchmark: BenchmarkAccount = {
        benchmark_name:
          String(getMapped(row, "benchmark_name", map) || "").trim() || `Benchmark ${index + 1}`,
        platform: normalizePlatform(getMapped(row, "platform", map), fallbackUrl),
        handle_or_url: handleOrUrl || fallbackUrl || `benchmark-${index + 1}`,
        niche: String(getMapped(row, "niche", map) || "").trim() || undefined,
        followers_current: toNumber(getMapped(row, "followers_current", map)),
        avg_views: toNumber(getMapped(row, "avg_views", map)),
        avg_engagement: toNumber(getMapped(row, "avg_engagement", map)),
        posting_frequency: toNumber(getMapped(row, "posting_frequency", map)),
        notes: String(getMapped(row, "notes", map) || "").trim() || undefined,
      };
      return benchmark;
    })
    .filter((row) => Boolean(row.handle_or_url));
}

export function detectInputModes(normalized: NormalizedData): InputMode[] {
  const hasStructured = normalized.content.length > 0 || normalized.accounts.length > 0;
  const hasLinks = normalized.links.length > 0;
  const hasBench = normalized.benchmarks.length > 0 || normalized.benchmarkNotes.length > 0;

  const modes: InputMode[] = [];
  if (hasLinks && !hasStructured) modes.push("link-first");
  if (hasStructured && !hasLinks) modes.push("structured-data");
  if (hasStructured && hasLinks) modes.push("hybrid");
  if (hasBench) modes.push("benchmark-add-on");

  if (!modes.length) modes.push("structured-data");
  return modes;
}
