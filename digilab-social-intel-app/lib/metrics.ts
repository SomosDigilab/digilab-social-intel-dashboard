import type {
  AccountRow,
  ContentMetrics,
  ContentRow,
  KPIBundle,
  RankedContent,
} from "@/types/social";

function safeDiv(num?: number | null, den?: number | null): number | null {
  if (num === null || num === undefined || den === null || den === undefined || den === 0) return null;
  return num / den;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function asNumber(v?: number | null): number {
  return Number.isFinite(v as number) ? (v as number) : 0;
}

export function computeContentMetrics(content: ContentRow, followersCurrent?: number | null): ContentMetrics {
  const likes = asNumber(content.likes);
  const comments = asNumber(content.comments);
  const shares = asNumber(content.shares);
  const saves = asNumber(content.saves);
  const clicks = asNumber(content.clicks);
  const impressions = content.impressions ?? null;
  const reach = content.reach ?? null;

  const totalEngagements = likes + comments + shares + saves;
  const proxyFlags: string[] = [];

  const engagementRateByReach = safeDiv(totalEngagements, reach);
  const engagementRateByFollowers = safeDiv(totalEngagements, followersCurrent ?? null);

  let saveRate = safeDiv(saves, reach);
  if (saveRate === null && impressions) {
    saveRate = safeDiv(saves, impressions);
    if (saveRate !== null) proxyFlags.push("save_rate_proxy_impressions");
  }

  let shareRate = safeDiv(shares, reach);
  if (shareRate === null && impressions) {
    shareRate = safeDiv(shares, impressions);
    if (shareRate !== null) proxyFlags.push("share_rate_proxy_impressions");
  }

  let commentRate = safeDiv(comments, reach);
  if (commentRate === null && impressions) {
    commentRate = safeDiv(comments, impressions);
    if (commentRate !== null) proxyFlags.push("comment_rate_proxy_impressions");
  }

  let ctr = safeDiv(clicks, impressions);
  if (ctr === null && reach) {
    ctr = safeDiv(clicks, reach);
    if (ctr !== null) proxyFlags.push("ctr_proxy_reach");
  }

  const retention = content.retention_rate ?? null;

  return {
    total_engagements: totalEngagements,
    engagement_rate_by_reach: engagementRateByReach,
    engagement_rate_by_followers: engagementRateByFollowers,
    save_rate: saveRate,
    share_rate: shareRate,
    comment_rate: commentRate,
    ctr,
    retention_rate: retention,
    performance_index: null,
    proxy_flags: proxyFlags,
  };
}

export function computeKpis(contentWithMetrics: RankedContent[], accounts: AccountRow[]): KPIBundle {
  const list = contentWithMetrics.map((x) => x.metrics);

  const totalEngagements = list.reduce((acc, x) => acc + x.total_engagements, 0);
  const values = (selector: (m: ContentMetrics) => number | null) =>
    list
      .map(selector)
      .filter((x): x is number => typeof x === "number" && Number.isFinite(x));

  const followersStart = accounts
    .map((a) => a.followers_start)
    .filter((x): x is number => typeof x === "number" && x > 0);
  const followersEnd = accounts
    .map((a) => a.followers_end)
    .filter((x): x is number => typeof x === "number" && x >= 0);

  const followerGrowthRate =
    followersStart.length && followersEnd.length
      ? safeDiv(
          followersEnd.reduce((a, b) => a + b, 0) - followersStart.reduce((a, b) => a + b, 0),
          followersStart.reduce((a, b) => a + b, 0)
        )
      : null;

  const postingFrequency = median(
    accounts
      .map((a) => {
        if (!a.period_start || !a.period_end || !a.total_posts) return null;
        const s = new Date(a.period_start).getTime();
        const e = new Date(a.period_end).getTime();
        if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return null;
        const days = Math.max(1, Math.round((e - s) / 86400000));
        return a.total_posts / days;
      })
      .filter((x): x is number => typeof x === "number" && Number.isFinite(x))
  );

  return {
    total_engagements: totalEngagements || null,
    engagement_rate_by_reach: median(values((m) => m.engagement_rate_by_reach)),
    engagement_rate_by_followers: median(values((m) => m.engagement_rate_by_followers)),
    save_rate: median(values((m) => m.save_rate)),
    share_rate: median(values((m) => m.share_rate)),
    comment_rate: median(values((m) => m.comment_rate)),
    ctr: median(values((m) => m.ctr)),
    retention_rate: median(values((m) => m.retention_rate)),
    follower_growth_rate: followerGrowthRate,
    posting_frequency: postingFrequency,
  };
}

export function buildTrends(contentWithMetrics: RankedContent[]): Array<{ date: string; engagements: number; posts: number }> {
  const grouped = new Map<string, { engagements: number; posts: number }>();
  contentWithMetrics.forEach((row) => {
    const date = row.publish_date || "undated";
    const prev = grouped.get(date) || { engagements: 0, posts: 0 };
    prev.engagements += row.metrics.total_engagements;
    prev.posts += 1;
    grouped.set(date, prev);
  });

  return Array.from(grouped.entries())
    .map(([date, value]) => ({ date, engagements: value.engagements, posts: value.posts }))
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
}
