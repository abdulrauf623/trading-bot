import { serverEnv } from "@/lib/env/server";
import { DailyBar, QuoteSnapshot } from "@/lib/types/domain";
import { fetchJson } from "@/lib/adapters/httpClient";

type AlpacaLatestTradeResponse = {
  trade?: {
    p: number;
    t: string;
  };
};

type AlpacaBarsResponse = {
  bars?: Array<{
    t: string;
    o: number;
    h: number;
    l: number;
    c: number;
    v: number;
  }>;
};

// Multi-symbol responses — Alpaca wraps per-symbol data under the symbol key
type AlpacaMultiBarsResponse = {
  bars?: Record<
    string,
    Array<{ t: string; o: number; h: number; l: number; c: number; v: number }>
  >;
  next_page_token?: string | null;
};

type AlpacaSnapshotsResponse = Record<
  string,
  {
    latestTrade?: { p: number; t: string };
    dailyBar?: { t: string; o: number; h: number; l: number; c: number; v: number };
  }
>;

type AlpacaNewsResponse = {
  news?: Array<{
    id: number;
    headline: string;
    summary?: string;
    source: string;
    created_at: string;
    url: string;
  }>;
};

function ensureCredentials(): void {
  if (!serverEnv.ALPACA_API_KEY || !serverEnv.ALPACA_API_SECRET) {
    throw new Error("Alpaca credentials not configured on server");
  }
}

function authHeaders(): HeadersInit {
  ensureCredentials();
  return {
    "APCA-API-KEY-ID": serverEnv.ALPACA_API_KEY || "",
    "APCA-API-SECRET-KEY": serverEnv.ALPACA_API_SECRET || "",
  };
}

function mapBar(bar: { t: string; o: number; h: number; l: number; c: number; v: number }): DailyBar {
  return { t: bar.t, o: bar.o, h: bar.h, l: bar.l, c: bar.c, v: bar.v };
}

// Single-ticker endpoints (used by getPricePackage for individual evaluations)

export async function fetchLatestQuote(ticker: string): Promise<QuoteSnapshot> {
  const url = `${serverEnv.ALPACA_DATA_BASE_URL}/v2/stocks/${encodeURIComponent(ticker)}/trades/latest?feed=iex`;
  const payload = await fetchJson<AlpacaLatestTradeResponse>(url, { headers: authHeaders() });
  if (!payload.trade?.p) {
    throw new Error(`No latest trade returned for ${ticker}`);
  }

  return {
    ticker,
    price: payload.trade.p,
    asOf: payload.trade.t,
    source: "Alpaca",
  };
}

export async function fetchDailyBars(ticker: string, start: Date, end: Date): Promise<DailyBar[]> {
  const query = new URLSearchParams({
    timeframe: "1Day",
    start: start.toISOString(),
    end: end.toISOString(),
    adjustment: "all",
    feed: "iex",
    limit: "1000",
    sort: "asc",
  });

  const url = `${serverEnv.ALPACA_DATA_BASE_URL}/v2/stocks/${encodeURIComponent(ticker)}/bars?${query.toString()}`;
  const payload = await fetchJson<AlpacaBarsResponse>(url, { headers: authHeaders() });

  return (payload.bars || []).map(mapBar);
}

// Multi-symbol batch endpoints — replaces N individual calls with 1 request each

export async function fetchMultiBars(
  tickers: string[],
  start: Date,
  end: Date
): Promise<Record<string, DailyBar[]>> {
  if (tickers.length === 0) return {};

  const query = new URLSearchParams({
    symbols: tickers.join(","),
    timeframe: "1Day",
    start: start.toISOString(),
    end: end.toISOString(),
    adjustment: "all",
    feed: "iex",
    limit: "10000",
    sort: "asc",
  });

  const url = `${serverEnv.ALPACA_DATA_BASE_URL}/v2/stocks/bars?${query.toString()}`;
  const payload = await fetchJson<AlpacaMultiBarsResponse>(url, { headers: authHeaders() });

  const result: Record<string, DailyBar[]> = {};
  for (const ticker of tickers) {
    result[ticker] = (payload.bars?.[ticker] ?? []).map(mapBar);
  }
  return result;
}

export async function fetchMultiSnapshots(
  tickers: string[]
): Promise<Record<string, QuoteSnapshot | null>> {
  if (tickers.length === 0) return {};

  const query = new URLSearchParams({ symbols: tickers.join(","), feed: "iex" });
  const url = `${serverEnv.ALPACA_DATA_BASE_URL}/v2/stocks/snapshots?${query.toString()}`;
  const payload = await fetchJson<AlpacaSnapshotsResponse>(url, { headers: authHeaders() });

  const result: Record<string, QuoteSnapshot | null> = {};
  for (const ticker of tickers) {
    const snap = payload[ticker];
    const price = snap?.latestTrade?.p;
    result[ticker] = price
      ? { ticker, price, asOf: snap.latestTrade!.t, source: "Alpaca" }
      : null;
  }
  return result;
}

export async function fetchAlpacaNews(
  ticker: string,
  start: Date,
  end: Date
): Promise<AlpacaNewsResponse["news"]> {
  if (!serverEnv.ALPACA_NEWS_ENABLED) {
    return [];
  }

  const query = new URLSearchParams({
    symbols: ticker,
    start: start.toISOString(),
    end: end.toISOString(),
    include_content: "false",
    limit: "50",
    sort: "desc",
  });

  const url = `${serverEnv.ALPACA_DATA_BASE_URL}/v1beta1/news?${query.toString()}`;
  const payload = await fetchJson<AlpacaNewsResponse>(url, { headers: authHeaders() });
  return payload.news || [];
}
