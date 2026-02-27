import { parseLookbackDays } from "@/lib/utils";
import { getUniverse } from "@/lib/services/universeService";
import { getMultiPricePackages } from "@/lib/services/marketDataService";
import { FeedItem, SourceStatus } from "@/lib/types/domain";
import { scoreWellPerformingStock } from "@/lib/scoring/feedScoring";

export async function buildWellPerformingFeed(input: {
  universe: string | null;
  lookback: string | null;
  limit: number;
}): Promise<{
  items: FeedItem[];
  sources: SourceStatus[];
  partial: boolean;
  definition: string;
}> {
  const lookbackDays = parseLookbackDays(input.lookback);
  const tickers = await getUniverse(input.universe);
  const sources: SourceStatus[] = [{ name: "Universe", ok: true, message: `${tickers.length} tickers` }];

  // Single batch fetch: checks cache for all tickers, then makes at most 2 Alpaca
  // calls (multi-bars + multi-snapshots) for the entire set of cache misses.
  // Previously this was Promise.all(tickers.map(t => getPricePackage(t))) which
  // fired up to 60 simultaneous Alpaca requests on every feed load.
  const priceMap = await getMultiPricePackages(tickers);

  const scored: FeedItem[] = [];
  let partial = false;

  for (const ticker of tickers) {
    const market = priceMap.get(ticker);
    if (!market || !market.bars.length) {
      partial = true;
      continue;
    }

    const boundedBars = market.bars.slice(-Math.max(lookbackDays, 252));
    scored.push(scoreWellPerformingStock(ticker, boundedBars));
    sources.push(...market.sources.map((s) => ({ ...s, name: `${s.name} (${ticker})` })));
    partial = partial || market.partial;
  }

  const items = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(100, input.limit)));

  const definition =
    "Score blends 3M/6M/12M momentum, 30D realized volatility penalty, 30D liquidity floor, and 6M max drawdown constraint.";

  return {
    items,
    sources,
    partial,
    definition,
  };
}
