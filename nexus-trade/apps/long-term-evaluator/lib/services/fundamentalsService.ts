import { CACHE_TTL } from "@/lib/constants";
import { fetchCompanyFacts, resolveTickerToCik } from "@/lib/adapters/secEdgarAdapter";
import { getCachedFundamentals, saveFundamentalsSnapshot } from "@/lib/cache/cacheService";
import { deriveFundamentalsFromCompanyFacts } from "@/lib/services/secFactsMapper";
import { DataCoverage, FundamentalsDerived, SourceStatus } from "@/lib/types/domain";

export async function getFundamentalsForTicker(ticker: string): Promise<{
  cik: string | null;
  companyName: string | null;
  factsJson: unknown;
  derived: FundamentalsDerived;
  coverage: DataCoverage;
  sources: SourceStatus[];
  partial: boolean;
}> {
  const sources: SourceStatus[] = [];

  try {
    const profile = await resolveTickerToCik(ticker);
    if (!profile) {
      sources.push({ name: "SEC companyfacts", ok: false, message: "CIK not found for ticker." });
      return {
        cik: null,
        companyName: null,
        factsJson: {},
        derived: {},
        coverage: {},
        sources,
        partial: true,
      };
    }

    const facts = await fetchCompanyFacts(profile.cik);
    const mapped = deriveFundamentalsFromCompanyFacts(facts);

    await saveFundamentalsSnapshot(ticker, facts, {
      derived: mapped.derived,
      coverage: mapped.coverage,
    });

    sources.push({ name: "SEC companyfacts", ok: true });

    return {
      cik: profile.cik,
      companyName: profile.companyName,
      factsJson: facts,
      derived: mapped.derived,
      coverage: mapped.coverage,
      sources,
      partial: false,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    sources.push({ name: "SEC companyfacts", ok: false, message });

    const cached = await getCachedFundamentals(ticker, CACHE_TTL.FUNDAMENTALS_MS);
    if (!cached) {
      return {
        cik: null,
        companyName: null,
        factsJson: {},
        derived: {},
        coverage: {},
        sources,
        partial: true,
      };
    }

    sources.push({ name: "Fundamentals cache", ok: true, message: "Using cached fundamentals snapshot." });

    const derivedPayload = cached.derivedMetricsJson as {
      derived?: FundamentalsDerived;
      coverage?: DataCoverage;
    };

    return {
      cik: null,
      companyName: null,
      factsJson: cached.factsJson,
      derived: derivedPayload.derived || {},
      coverage: derivedPayload.coverage || {},
      sources,
      partial: true,
    };
  }
}
