export const DISCLAIMER_TEXT =
  "Not financial advice. For research and educational use only. Verify all data independently.";

export const CACHE_TTL = {
  // Daily bars don't change intraday; quote is good for 5 min for long-term evaluation
  PRICE_MS: 5 * 60_000,
  FUNDAMENTALS_MS: 24 * 60 * 60 * 1000,
  FILINGS_MS: 30 * 60 * 1000,
  NEWS_MS: 30 * 60 * 1000,
  // Feed score only needs refresh every 5 min — it uses daily bars, not tick data
  FEED_MS: 5 * 60_000,
};

export const DEFAULT_UNIVERSE = [
  "AAPL", "MSFT", "NVDA", "AMZN", "GOOGL", "META", "TSLA", "BRK.B", "JPM", "V",
  "UNH", "LLY", "XOM", "AVGO", "PG", "MA", "HD", "COST", "MRK", "ABBV", "KO", "PEP",
  "WMT", "MCD", "ORCL", "CRM", "ADBE", "AMD", "NFLX", "INTC",
];
