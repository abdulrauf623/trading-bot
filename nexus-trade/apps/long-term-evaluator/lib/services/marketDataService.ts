import { CACHE_TTL } from "@/lib/constants";
import {
  fetchDailyBars,
  fetchLatestQuote,
  fetchMultiBars,
  fetchMultiSnapshots,
} from "@/lib/adapters/alpacaMarketAdapter";
import { getCachedPriceSnapshot, savePriceSnapshot } from "@/lib/cache/cacheService";
import { DailyBar, QuoteSnapshot, SourceStatus } from "@/lib/types/domain";

type PricePackage = {
  quote: QuoteSnapshot | null;
  bars: DailyBar[];
  sources: SourceStatus[];
  partial: boolean;
};

// Cache-first: only call Alpaca when the DB cache is stale or missing.
export async function getPricePackage(ticker: string): Promise<PricePackage> {
  const sources: SourceStatus[] = [];

  const cached = await getCachedPriceSnapshot(ticker, CACHE_TTL.PRICE_MS);
  if (cached) {
    sources.push({ name: "Price cache", ok: true });
    return { quote: cached.quote, bars: cached.bars, sources, partial: false };
  }

  try {
    const end = new Date();
    const start = new Date(Date.now() - 420 * 24 * 60 * 60 * 1000);

    const [quote, bars] = await Promise.all([
      fetchLatestQuote(ticker),
      fetchDailyBars(ticker, start, end),
    ]);

    await savePriceSnapshot(ticker, quote, bars);
    sources.push({ name: "Alpaca market data", ok: true });

    return { quote, bars, sources, partial: false };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    sources.push({ name: "Alpaca market data", ok: false, message });
    return { quote: null, bars: [], sources, partial: true };
  }
}

// Batch fetch for multiple tickers: checks cache for all, then makes AT MOST 2 Alpaca
// calls (multi-bars + multi-snapshots) for the entire set of cache misses — regardless
// of how many tickers are requested.
export async function getMultiPricePackages(tickers: string[]): Promise<Map<string, PricePackage>> {
  const result = new Map<string, PricePackage>();
  const cacheMisses: string[] = [];

  // Phase 1: serve from cache wherever possible
  await Promise.all(
    tickers.map(async (ticker) => {
      const cached = await getCachedPriceSnapshot(ticker, CACHE_TTL.PRICE_MS);
      if (cached) {
        result.set(ticker, {
          quote: cached.quote,
          bars: cached.bars,
          sources: [{ name: "Price cache", ok: true }],
          partial: false,
        });
      } else {
        cacheMisses.push(ticker);
      }
    })
  );

  if (cacheMisses.length === 0) return result;

  // Phase 2: single batch call to Alpaca for all cache misses
  const end = new Date();
  const start = new Date(Date.now() - 420 * 24 * 60 * 60 * 1000);

  try {
    const [multiBars, multiSnapshots] = await Promise.all([
      fetchMultiBars(cacheMisses, start, end),
      fetchMultiSnapshots(cacheMisses),
    ]);

    await Promise.all(
      cacheMisses.map(async (ticker) => {
        const bars = multiBars[ticker] ?? [];
        const quote = multiSnapshots[ticker] ?? null;

        if (bars.length > 0 && quote) {
          await savePriceSnapshot(ticker, quote, bars);
        }

        result.set(ticker, {
          quote,
          bars,
          sources: [{ name: "Alpaca market data", ok: true }],
          partial: !quote || bars.length === 0,
        });
      })
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    for (const ticker of cacheMisses) {
      result.set(ticker, {
        quote: null,
        bars: [],
        sources: [{ name: "Alpaca market data", ok: false, message }],
        partial: true,
      });
    }
  }

  return result;
}
