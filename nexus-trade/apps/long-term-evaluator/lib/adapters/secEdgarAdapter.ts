import { serverEnv } from "@/lib/env/server";
import { fetchJson } from "@/lib/adapters/httpClient";
import { FilingItem } from "@/lib/types/domain";

type TickerMapResponse = Record<
  string,
  {
    cik_str: number;
    ticker: string;
    title: string;
  }
>;

type SubmissionsResponse = {
  filings?: {
    recent?: {
      accessionNumber?: string[];
      filingDate?: string[];
      form?: string[];
      primaryDocument?: string[];
      primaryDocDescription?: string[];
    };
  };
};

type CompanyFactsResponse = {
  cik: number;
  entityName: string;
  facts?: Record<string, Record<string, { units?: Record<string, Array<{ end?: string; filed?: string; val?: number }> > }>>;
};

const SEC_BASE = "https://data.sec.gov";
const tickerMapCache: { data: TickerMapResponse | null; asOf: number } = { data: null, asOf: 0 };

function secHeaders(): HeadersInit {
  return {
    "User-Agent": serverEnv.SEC_USER_AGENT,
    "Accept-Encoding": "gzip, deflate",
    "Accept": "application/json",
  };
}

export async function fetchTickerMap(): Promise<TickerMapResponse> {
  const now = Date.now();
  if (tickerMapCache.data && now - tickerMapCache.asOf < 24 * 60 * 60 * 1000) {
    return tickerMapCache.data;
  }

  const data = await fetchJson<TickerMapResponse>(`${SEC_BASE}/files/company_tickers.json`, {
    headers: secHeaders(),
  });

  tickerMapCache.data = data;
  tickerMapCache.asOf = now;
  return data;
}

export async function resolveTickerToCik(ticker: string): Promise<{ cik: string; companyName: string } | null> {
  const upperTicker = ticker.toUpperCase();
  const map = await fetchTickerMap();
  const found = Object.values(map).find((item) => item.ticker?.toUpperCase() === upperTicker);
  if (!found) return null;

  return {
    cik: String(found.cik_str).padStart(10, "0"),
    companyName: found.title,
  };
}

export async function fetchCompanyFacts(cik: string): Promise<CompanyFactsResponse> {
  return fetchJson<CompanyFactsResponse>(`${SEC_BASE}/api/xbrl/companyfacts/CIK${cik}.json`, {
    headers: secHeaders(),
  });
}

export async function fetchRecentFilings(cik: string, ticker: string, limit = 20): Promise<FilingItem[]> {
  const payload = await fetchJson<SubmissionsResponse>(`${SEC_BASE}/submissions/CIK${cik}.json`, {
    headers: secHeaders(),
  });

  const recent = payload.filings?.recent;
  const accessions = recent?.accessionNumber || [];
  const forms = recent?.form || [];
  const filedDates = recent?.filingDate || [];
  const docs = recent?.primaryDocument || [];
  const titles = recent?.primaryDocDescription || [];

  const out: FilingItem[] = [];
  for (let i = 0; i < accessions.length && out.length < limit; i += 1) {
    const accession = accessions[i];
    const accessionNoDashes = accession?.replace(/-/g, "") || "";
    const primaryDocument = docs[i] || "";
    if (!accession || !primaryDocument) continue;

    const url = `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${accessionNoDashes}/${primaryDocument}`;

    out.push({
      ticker,
      filedAt: new Date(filedDates[i]).toISOString(),
      formType: forms[i] || "UNKNOWN",
      accession,
      url,
      title: titles[i] || undefined,
      source: "SEC",
    });
  }

  return out;
}
