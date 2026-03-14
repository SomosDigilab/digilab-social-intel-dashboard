# digilab-social-intel Dashboard

Production-ready social media intelligence dashboard built with **Next.js + TypeScript + Tailwind**.

It supports the digilab-social-intel workflow:
1. Identify input mode (link-first / structured-data / hybrid / benchmark add-on)
2. Normalize data into a unified schema
3. Compute core KPIs
4. Rank top content by weighted logic
5. Run mixed benchmarking (quantitative + qualitative)
6. Render a strategic, client-facing report

## Tech Stack
- Next.js 16 (App Router)
- TypeScript
- Tailwind CSS v4
- Papa Parse (CSV/TSV ingestion)
- ExcelJS (XLSX ingestion)

## Features
- CSV/TSV/XLSX upload
- Paste Google Sheets table (tab/csv)
- Optional social links input
- Optional benchmark account input
- Optional benchmark CSV/XLSX upload
- Optional qualitative benchmark notes
- Auto field mapping + manual mapping override
- KPI engine with unavailable-metric handling (`N/D`)
- Top-5 ranking engine with weighted performance index
- Benchmark engine (quantitative + qualitative)
- Dashboard report sections:
  - Executive summary
  - KPI dashboard
  - Content performance snapshot
  - Top 3 content breakdown
  - Benchmark
  - Insights and diagnosis (quantitative / qualitative / inference)
  - 30-day action plan
  - Data gaps and caveats
- Export summary JSON
- Export KPI CSV
- Export Top Content CSV
- Print-ready report mode
- Dark/light mode

## Project Structure
- `app/` - Next.js app router pages and global styles
- `components/` - UI components (`dashboard-app`, trend chart, theme toggle)
- `lib/` - normalization, metrics, ranking, benchmark, report, export logic
- `types/` - TypeScript domain types
- `public/samples/` - sample CSV benchmark/content files

## Local Setup
```bash
cd "/Users/stephaniebadell/Documents/New project/digilab-social-intel-app"
npm install
npm run dev
```
Open: `http://localhost:3000`

## Build Validation
```bash
npm run lint
npm run build
npm run start
```

## Smoke Tests
```bash
npm run test:smoke
```
Coverage includes:
- load sample data
- upload content CSV
- upload benchmark CSV
- toggle dark/light mode
- trigger printable report action

## Vercel Deployment
1. Push project to GitHub.
2. In Vercel, click **Add New Project**.
3. Import the repo.
4. Framework preset: **Next.js** (auto-detected).
5. Build command: `npm run build`.
6. Output: default Next.js output.
7. Deploy.

No required environment variables for current version.

## Supported Input Schema

### Account-level fields
`platform, brand_name, account_name, account_handle, profile_url, niche, period_start, period_end, followers_start, followers_end, followers_current, accounts_reached, impressions_total, profile_visits, website_clicks, total_posts, total_videos`

### Content-level fields
`content_id, content_url, content_title, content_type, format, publish_date, campaign_name, topic, objective, impressions, reach, views, watch_time_seconds, avg_watch_time_seconds, retention_rate, completion_rate, likes, comments, shares, saves, clicks, followers_gained, followers_lost, spend`

### Benchmark fields
`benchmark_name, platform, handle_or_url, niche, followers_current, avg_views, avg_engagement, posting_frequency, notes`

## Notes on Data Integrity
- Structured data is treated as source of truth.
- Public link analysis is supplemental only.
- Missing denominators are never fabricated; metrics are shown as `N/D`.
- Proxy metrics are labeled when using impressions/reach substitutes.

## Sample Files
- `public/samples/content-sample.csv`
- `public/samples/benchmark-sample.csv`
