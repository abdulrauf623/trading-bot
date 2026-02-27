# Long-Term Stock Evaluator (MVP)

Production-style MVP for:
- Well-performing stocks feed
- Explainable long-term ticker evaluation
- SEC filings + news timeline (free sources)

## Architecture

### Why Next.js API routes (chosen backend)
- Keeps frontend + backend in one deployable unit.
- Easy server-only secrets handling (no API keys in browser).
- Route handlers work cleanly with Prisma and typed TS modules.

### Module layout

```text
apps/long-term-evaluator
├─ app/
│  ├─ api/
│  │  ├─ stocks/feed/route.ts
│  │  └─ stocks/[ticker]/{evaluate,news,filings}/route.ts
│  ├─ stocks/[ticker]/page.tsx
│  ├─ components/
│  ├─ page.tsx
│  ├─ layout.tsx
│  └─ globals.css
├─ lib/
│  ├─ adapters/           # Alpaca, SEC, RSS adapters
│  ├─ cache/              # DB-backed cache utilities
│  ├─ env/                # server env parsing
│  ├─ news/               # significance ranking
│  ├─ rate-limit/         # per-IP server rate limiter
│  ├─ scoring/            # feed + long-term scoring formulas
│  ├─ services/           # orchestration layer
│  ├─ types/              # shared domain interfaces
│  ├─ http.ts             # API envelope + error helpers
│  └─ prisma.ts
├─ prisma/schema.prisma
├─ scripts/{seed-universe,cron-refresh}.ts
├─ tests/{unit,integration}
├─ .env.example
├─ Dockerfile
├─ docker-compose.yml
└─ README.md
```

## Data sources

### Market data
- Alpaca market data API (quotes + bars).

### Fundamentals + filings
- SEC EDGAR:
  - `companyfacts`
  - `submissions`
  - `company_tickers.json`

### News
- Google News RSS (server-side parser)
- Alpaca News (optional; auto-disabled if unavailable)
- SEC filings are shown in timeline as primary material events.

## Explainability guarantees
- Every score block includes metrics, thresholds, values, weights, contributions, rationale.
- Missing metrics are explicitly marked in `dataCoverage`.
- Missing data does **not** hard-fail; scores adjust by excluding missing metric weights from block denominator.
- API + UI include disclaimer: **not financial advice**.

## API endpoints

- `GET /api/stocks/feed?universe=watchlist&lookback=12m&limit=25`
- `GET /api/stocks/:ticker/evaluate?newsWindow=7d`
- `GET /api/stocks/:ticker/news?window=7d`
- `GET /api/stocks/:ticker/filings?limit=20`

Envelope shape:
- `success`
- `asOf`
- `disclaimer`
- `sourcesUsed`
- `partial`
- `data`

## Caching policy

- Price snapshots: 15–60s (`60s` default)
- Fundamentals: 12–24h (`24h` default)
- Filings/news: 15–60m (`30m` default)

All cached snapshots are persisted in Postgres tables defined in Prisma schema.

## Setup

1. Install dependencies

```bash
cd apps/long-term-evaluator
npm install
```

2. Configure env

```bash
cp .env.example .env
# fill DATABASE_URL and server-side API keys
```

3. Prisma

```bash
npm run prisma:generate
npm run prisma:migrate
npm run db:seed
```

4. Run app

```bash
npm run dev
```

5. Optional cron warm-cache process

```bash
npm run cron:refresh
```

## Docker (optional)

```bash
docker compose up --build
```

This starts Postgres + app container.

## Tests

```bash
npm run test
```

Includes:
- Unit tests for scoring and SEC mapping
- Integration test for ticker evaluation service with mocked adapters

## Security notes
- Alpaca keys are **server-only** (never sent to frontend).
- Route handlers enforce server-side rate limits by client IP.
- SEC API requests include required `User-Agent`.

## MVP limitations
- Universe is default list + DB watchlist; no automatic broad index ingestion yet.
- Valuation sanity checks use proxies when data exists (P/E, P/S), otherwise `unknown`.
- Sentiment is placeholder (`null`) unless an additional NLP model is added.

## Phase 2 improvements

1. Add source reputation scoring backed by configurable source registry.
2. Add earnings transcript ingestion and management-guidance change detection.
3. Add robust filing parser for 8-K item extraction and automated red-flag detection.
4. Add async queue (BullMQ) for scheduled multi-ticker refresh and retries.
5. Add user auth + per-user watchlists and personalized scoring preferences.
6. Add charting (price + event overlays + score history) on ticker page.
7. Add observability (structured logs + OpenTelemetry traces + error alerts).
