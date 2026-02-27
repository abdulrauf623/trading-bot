import { NextRequest } from "next/server";
import { getPricePackage } from "@/lib/services/marketDataService";
import { apiError, apiOk } from "@/lib/http";

// Proxy endpoint consumed by the Vite trading app's REST polling fallback.
// Using getPricePackage keeps this cache-consistent with the evaluator — the
// 5-minute DB cache means repeated polls from multiple bot symbols don't each
// issue a fresh Alpaca request. Alpaca credentials stay server-side only.
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const symbol = searchParams.get("symbol")?.trim().toUpperCase();
    if (!symbol) {
      return apiError("symbol query parameter is required", 400);
    }

    const pkg = await getPricePackage(symbol);

    if (!pkg.quote) {
      return apiError(`No quote available for ${symbol}`, 503, pkg.sources);
    }

    return apiOk(
      { symbol, price: pkg.quote.price, asOf: pkg.quote.asOf, source: pkg.quote.source },
      pkg.sources,
      pkg.partial
    );
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "Quote fetch failed", 500);
  }
}
