# Long-Term Stock Evaluator - Implementation Plan

## 1. Product scope (MVP)

### Objectives
1. Feed of "well-performing" stocks with configurable lookback and clear criteria.
2. Ticker-level long-term evaluation with explainable scoring, valuation sanity checks, risks, news, and filings.
3. Robust degraded behavior under source outages/rate limits.

### Non-negotiables implemented
- Server-side keys only
- Partial responses + source availability flags
- Deterministic score explanation with thresholds and metric values
- Not financial advice disclaimer in API + UI
- DB-backed caching
- Server-side per-IP rate limit

## 2. Technical design

### Chosen backend style
- Next.js API route handlers.
- Reason: single deployable full-stack unit, strict server-only secrets, typed integration with frontend.

### Service boundaries
- Adapters:
  - Alpaca market data (`lib/adapters/alpacaMarketAdapter.ts`)
  - SEC EDGAR (`lib/adapters/secEdgarAdapter.ts`)
  - RSS (`lib/adapters/rssNewsAdapter.ts`)
- Services:
  - Feed service
  - Evaluation orchestration service
  - Fundamentals mapper service
  - Filing/news services
- Scoring:
  - Feed score
  - Long-term block score

## 3. Data contracts and API

### Endpoints
- `GET /api/stocks/feed?universe=watchlist&lookback=12m&limit=25`
- `GET /api/stocks/:ticker/evaluate?newsWindow=7d`
- `GET /api/stocks/:ticker/news?window=7d`
- `GET /api/stocks/:ticker/filings?limit=20`

### Envelope
- `success`, `asOf`, `disclaimer`, `sourcesUsed`, `partial`, `data`

## 4. Scoring model details

### Well-performing feed score (0-100)
- Momentum blend (3M/6M/12M): weight 55%
- Volatility penalty (30D realized vol): weight 20%
- Liquidity floor (30D avg volume): weight 15%
- Drawdown control (6M max DD): weight 10%

### Long-term quality score (0-100)
Blocks:
- Business quality: 30
- Financial health: 25
- Growth: 25
- Market/valuation sanity: 20

Missing data handling:
- Missing metric does not auto-fail.
- Block denominator excludes missing metric weights.
- Coverage table explicitly reports availability.

Recommendation thresholds:
- >=70: Looks strong long-term
- 45-69.99: Mixed
- <45: High risk / unclear

## 5. Caching strategy
- Price: 60s
- Fundamentals: 24h
- Filings: 30m
- News: 30m

## 6. Reliability strategy
- Each source tracked independently with `sourcesUsed`.
- Fallback to DB cache where possible.
- `partial=true` for degraded responses.

## 7. Test strategy
- Unit: feed scoring, SEC fact mapper, long-term scorer.
- Integration: end-to-end evaluation service payload with mocked dependencies.

## 8. Security and compliance posture
- No credentials in frontend.
- SEC required `User-Agent` header included.
- Per-IP rate limiting in API layer.

## 9. MVP limitations
- Universe management is seeded/default (not user-auth watchlists yet).
- Valuation relies on available proxies.
- News sentiment classifier is placeholder-ready but not model-backed.

## 10. Phase 2 roadmap
1. Auth + per-user watchlists and preferences.
2. BullMQ queue for scheduled refresh and retries.
3. Transcript/event parser for richer earnings context.
4. Filing item-level extraction for 8-K significance.
5. Better source reputation model and cross-source dedupe.
6. Historical evaluation snapshots and drift tracking in UI.
