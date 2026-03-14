import type { AccountRow, ContentRow, RankedContent } from "@/types/social";
import { computeContentMetrics } from "@/lib/metrics";

function normalize(values: Array<number | null>): Array<number | null> {
  const valid = values.filter((x): x is number => typeof x === "number" && Number.isFinite(x));
  if (!valid.length) return values.map(() => null);
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  if (min === max) return values.map((x) => (x === null ? null : 1));
  return values.map((x) => (x === null ? null : (x - min) / (max - min)));
}

export function rankContent(content: ContentRow[], accounts: AccountRow[]): RankedContent[] {
  const followersMap = new Map(accounts.map((a) => [a.account_handle, a.followers_current ?? null]));

  const withMetrics: RankedContent[] = content.map((item) => {
    const metrics = computeContentMetrics(item, followersMap.get(item.account_handle) ?? null);
    return { ...item, metrics };
  });

  const erReach = normalize(withMetrics.map((x) => x.metrics.engagement_rate_by_reach));
  const shareRate = normalize(withMetrics.map((x) => x.metrics.share_rate));
  const saveRate = normalize(withMetrics.map((x) => x.metrics.save_rate));
  const ctr = normalize(withMetrics.map((x) => x.metrics.ctr));
  const retention = normalize(withMetrics.map((x) => x.metrics.retention_rate));
  const commentDepth = normalize(withMetrics.map((x) => x.metrics.comment_rate));

  return withMetrics
    .map((row, index) => {
      const vectors: Array<{ value: number | null; weight: number }> = [
        { value: erReach[index], weight: 0.35 },
        { value: shareRate[index], weight: 0.2 },
        { value: saveRate[index], weight: 0.2 },
        { value: ctr[index], weight: 0.15 },
        { value: retention[index], weight: 0.1 },
        { value: commentDepth[index], weight: 0.05 },
      ];

      let total = 0;
      let weight = 0;
      vectors.forEach((v) => {
        if (v.value !== null) {
          total += v.value * v.weight;
          weight += v.weight;
        }
      });

      const score = weight ? total / weight : null;
      return {
        ...row,
        metrics: {
          ...row.metrics,
          performance_index: score,
        },
      };
    })
    .sort((a, b) => {
      const aScore = a.metrics.performance_index ?? -1;
      const bScore = b.metrics.performance_index ?? -1;
      if (aScore === bScore) return b.metrics.total_engagements - a.metrics.total_engagements;
      return bScore - aScore;
    });
}
