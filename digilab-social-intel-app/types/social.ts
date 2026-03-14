export type Platform = "instagram" | "tiktok" | "youtube" | "facebook" | "unknown";

export type InputMode = "link-first" | "structured-data" | "hybrid" | "benchmark-add-on";

export interface LinkInput {
  url: string;
  platform: Platform;
}

export interface BenchmarkNote {
  account: string;
  platform: Platform;
  niche?: string;
  note: string;
}

export interface RawRecord {
  [key: string]: string | number | null | undefined;
}

export interface AccountRow {
  platform: Platform;
  brand_name?: string;
  account_name?: string;
  account_handle: string;
  profile_url?: string;
  niche?: string;
  period_start?: string;
  period_end?: string;
  followers_start?: number | null;
  followers_end?: number | null;
  followers_current?: number | null;
  accounts_reached?: number | null;
  impressions_total?: number | null;
  profile_visits?: number | null;
  website_clicks?: number | null;
  total_posts?: number | null;
  total_videos?: number | null;
}

export interface ContentRow {
  content_id: string;
  platform: Platform;
  account_handle: string;
  content_url?: string;
  content_title?: string;
  content_type?: string;
  format?: string;
  publish_date?: string;
  campaign_name?: string;
  topic?: string;
  objective?: string;
  impressions?: number | null;
  reach?: number | null;
  views?: number | null;
  watch_time_seconds?: number | null;
  avg_watch_time_seconds?: number | null;
  retention_rate?: number | null;
  completion_rate?: number | null;
  likes?: number | null;
  comments?: number | null;
  shares?: number | null;
  saves?: number | null;
  clicks?: number | null;
  followers_gained?: number | null;
  followers_lost?: number | null;
  spend?: number | null;
}

export interface BenchmarkAccount {
  benchmark_name: string;
  platform: Platform;
  handle_or_url: string;
  niche?: string;
  followers_current?: number | null;
  avg_views?: number | null;
  avg_engagement?: number | null;
  posting_frequency?: number | null;
  notes?: string;
}

export interface NormalizedData {
  accounts: AccountRow[];
  content: ContentRow[];
  benchmarks: BenchmarkAccount[];
  links: LinkInput[];
  benchmarkNotes: BenchmarkNote[];
}

export interface ContentMetrics {
  total_engagements: number;
  engagement_rate_by_reach: number | null;
  engagement_rate_by_followers: number | null;
  save_rate: number | null;
  share_rate: number | null;
  comment_rate: number | null;
  ctr: number | null;
  retention_rate: number | null;
  performance_index: number | null;
  proxy_flags: string[];
}

export interface KPIBundle {
  total_engagements: number | null;
  engagement_rate_by_reach: number | null;
  engagement_rate_by_followers: number | null;
  save_rate: number | null;
  share_rate: number | null;
  comment_rate: number | null;
  ctr: number | null;
  retention_rate: number | null;
  follower_growth_rate: number | null;
  posting_frequency: number | null;
}

export interface RankedContent extends ContentRow {
  metrics: ContentMetrics;
}

export interface BenchmarkComparison {
  metric: string;
  account_value: number | null;
  peer_value: number | null;
  gap: number | null;
  meaning: string;
}

export interface ReportSections {
  executiveSummary: string[];
  contentSnapshot: Array<{
    content_theme: string;
    platform: string;
    format: string;
    core_metric_win: string;
    weakness: string;
    decision: "Keep" | "Fix" | "Scale";
  }>;
  top3Breakdown: Array<{
    title: string;
    url?: string;
    whyLikelyWorked: string;
    strongestSignals: string;
    replicateNext: string;
  }>;
  quantitativeInsights: string[];
  qualitativeObservations: string[];
  inferences: string[];
  actionPlan: Array<{
    priority: "P1" | "P2" | "P3";
    action: string;
    why: string;
    owner: string;
    horizon: string;
    impact: string;
  }>;
  dataGaps: string[];
}

export interface AnalysisOutput {
  inputModes: InputMode[];
  normalized: NormalizedData;
  kpis: KPIBundle;
  rankedTop5: RankedContent[];
  benchmarkTable: BenchmarkComparison[];
  report: ReportSections;
  contentWithMetrics: RankedContent[];
  trends: Array<{ date: string; engagements: number; posts: number }>;
}
