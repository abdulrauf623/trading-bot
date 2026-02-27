import { CACHE_TTL } from "@/lib/constants";
import { fetchRecentFilings, resolveTickerToCik } from "@/lib/adapters/secEdgarAdapter";
import { getFilings, upsertFilings } from "@/lib/cache/cacheService";
import { FilingItem, SourceStatus } from "@/lib/types/domain";

export async function getFilingsForTicker(
  ticker: string,
  limit = 20
): Promise<{
  filings: FilingItem[];
  cik: string | null;
  companyName: string | null;
  sources: SourceStatus[];
  partial: boolean;
}> {
  const sources: SourceStatus[] = [];

  try {
    const profile = await resolveTickerToCik(ticker);
    if (!profile) {
      sources.push({ name: "SEC submissions", ok: false, message: "CIK not found for ticker." });
      const cachedOnly = await getFilings(ticker, limit);
      return {
        filings: cachedOnly,
        cik: null,
        companyName: null,
        sources,
        partial: true,
      };
    }

    const fresh = await fetchRecentFilings(profile.cik, ticker, limit);
    await upsertFilings(ticker, fresh);
    sources.push({ name: "SEC submissions", ok: true });

    return {
      filings: fresh,
      cik: profile.cik,
      companyName: profile.companyName,
      sources,
      partial: false,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    sources.push({ name: "SEC submissions", ok: false, message });

    const cached = await getFilings(ticker, limit);
    const hasRecent = cached.some((item) => Date.now() - new Date(item.filedAt).getTime() <= CACHE_TTL.FILINGS_MS);

    if (cached.length) {
      sources.push({ name: "Filings cache", ok: true, message: hasRecent ? "Using fresh cache" : "Using stale cache" });
    }

    return {
      filings: cached,
      cik: null,
      companyName: null,
      sources,
      partial: true,
    };
  }
}
