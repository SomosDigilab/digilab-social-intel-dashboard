import React from "react";

interface TrendPoint {
  date: string;
  engagements: number;
  posts: number;
}

interface Props {
  points: TrendPoint[];
}

export function TrendChart({ points }: Props) {
  if (!points.length) {
    return (
      <div className="rounded-2xl border border-dashed border-zinc-300 p-6 text-sm text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
        Sin datos de tendencia para el rango actual.
      </div>
    );
  }

  const width = 860;
  const height = 220;
  const pad = 28;
  const maxY = Math.max(...points.map((p) => p.engagements), 1);

  const scaled = points.map((point, index) => {
    const x = pad + (index * (width - pad * 2)) / Math.max(1, points.length - 1);
    const y = height - pad - (point.engagements / maxY) * (height - pad * 2);
    return { ...point, x, y };
  });

  const linePath = scaled
    .map((p, i) => `${i === 0 ? "M" : "L"}${p.x},${p.y}`)
    .join(" ");

  const areaPath = `${linePath} L${scaled[scaled.length - 1].x},${height - pad} L${scaled[0].x},${height - pad} Z`;

  return (
    <div className="rounded-2xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-950">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Trend de Engagement</h3>
        <span className="text-xs text-zinc-500 dark:text-zinc-400">Suma diaria</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="h-56 w-full">
        <path d={areaPath} fill="url(#trendFill)" opacity="0.4" />
        <path d={linePath} fill="none" stroke="#f59e0b" strokeWidth="3" strokeLinecap="round" />
        {scaled.map((p) => (
          <g key={`${p.date}-${p.x}`}>
            <circle cx={p.x} cy={p.y} r="3.5" fill="#111827" className="dark:fill-zinc-100" />
            <title>{`${p.date}: ${p.engagements.toLocaleString()} engagements`}</title>
          </g>
        ))}
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.02" />
          </linearGradient>
        </defs>
      </svg>
      <div className="mt-2 grid grid-cols-2 gap-2 text-xs text-zinc-500 dark:text-zinc-400 md:grid-cols-4">
        {scaled.slice(-4).map((p) => (
          <div key={p.date} className="rounded-lg bg-zinc-50 px-3 py-2 dark:bg-zinc-900">
            <div>{p.date}</div>
            <div className="font-semibold text-zinc-800 dark:text-zinc-100">{p.engagements.toLocaleString()}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
