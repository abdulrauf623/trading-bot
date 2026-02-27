import cron from "node-cron";
import { buildWellPerformingFeed } from "../lib/services/feedService";
import { evaluateTickerLongTerm } from "../lib/services/evaluationService";

const HOT_TICKERS = ["AAPL", "MSFT", "NVDA", "AMZN", "GOOGL"];

async function runRefresh() {
  console.log(`[cron] refresh started at ${new Date().toISOString()}`);
  await buildWellPerformingFeed({ universe: "watchlist", lookback: "12m", limit: 25 });

  for (const ticker of HOT_TICKERS) {
    try {
      await evaluateTickerLongTerm(ticker, "7d");
    } catch (error) {
      console.error(`[cron] failed ${ticker}`, error);
    }
  }

  console.log(`[cron] refresh finished at ${new Date().toISOString()}`);
}

cron.schedule("*/30 * * * *", () => {
  void runRefresh();
});

console.log("cron scheduler started (every 30 min)");
void runRefresh();
