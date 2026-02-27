import { prisma } from "@/lib/prisma";
import { DailyBar, FilingItem, NewsItem, QuoteSnapshot } from "@/lib/types/domain";

function withinTtl(asOf: Date, ttlMs: number): boolean {
  return Date.now() - asOf.getTime() <= ttlMs;
}

export async function getCachedPriceSnapshot(ticker: string, ttlMs: number): Promise<{
  quote: QuoteSnapshot;
  bars: DailyBar[];
} | null> {
  const latest = await prisma.stockPriceSnapshot.findFirst({
    where: { ticker },
    orderBy: { asOf: "desc" },
  });

  if (!latest || !withinTtl(latest.asOf, ttlMs)) return null;

  return {
    quote: latest.quoteJson as QuoteSnapshot,
    bars: latest.barsJson as DailyBar[],
  };
}

export async function savePriceSnapshot(ticker: string, quote: QuoteSnapshot, bars: DailyBar[]): Promise<void> {
  await prisma.stockPriceSnapshot.create({
    data: {
      ticker,
      asOf: new Date(),
      quoteJson: quote,
      barsJson: bars,
    },
  });
}

export async function getCachedFundamentals(ticker: string, ttlMs: number): Promise<{
  factsJson: unknown;
  derivedMetricsJson: unknown;
} | null> {
  const latest = await prisma.stockFundamentalsSnapshot.findFirst({
    where: { ticker },
    orderBy: { asOf: "desc" },
  });

  if (!latest || !withinTtl(latest.asOf, ttlMs)) return null;

  return {
    factsJson: latest.factsJson,
    derivedMetricsJson: latest.derivedMetricsJson,
  };
}

export async function saveFundamentalsSnapshot(
  ticker: string,
  factsJson: unknown,
  derivedMetricsJson: unknown
): Promise<void> {
  await prisma.stockFundamentalsSnapshot.create({
    data: {
      ticker,
      asOf: new Date(),
      factsJson: factsJson as object,
      derivedMetricsJson: derivedMetricsJson as object,
    },
  });
}

export async function upsertFilings(ticker: string, filings: FilingItem[]): Promise<void> {
  for (const filing of filings) {
    await prisma.stockFiling.upsert({
      where: {
        ticker_accession: {
          ticker,
          accession: filing.accession,
        },
      },
      update: {
        filedAt: new Date(filing.filedAt),
        formType: filing.formType,
        url: filing.url,
        title: filing.title,
        rawJson: filing as unknown as object,
      },
      create: {
        ticker,
        filedAt: new Date(filing.filedAt),
        formType: filing.formType,
        accession: filing.accession,
        url: filing.url,
        title: filing.title,
        rawJson: filing as unknown as object,
      },
    });
  }
}

export async function getFilings(ticker: string, limit = 20): Promise<FilingItem[]> {
  const rows = await prisma.stockFiling.findMany({
    where: { ticker },
    orderBy: { filedAt: "desc" },
    take: limit,
  });

  return rows.map((row) => ({
    ticker: row.ticker,
    filedAt: row.filedAt.toISOString(),
    formType: row.formType,
    accession: row.accession,
    url: row.url,
    title: row.title || undefined,
    source: "SEC",
  }));
}

export async function upsertNews(ticker: string, items: NewsItem[]): Promise<void> {
  for (const item of items) {
    await prisma.stockNewsItem.upsert({
      where: {
        ticker_url: {
          ticker,
          url: item.url,
        },
      },
      update: {
        publishedAt: new Date(item.publishedAt),
        source: item.source,
        title: item.title,
        summary: item.summary,
        sentiment: null,
        tags: item.tags,
        rawJson: (item.raw || item) as object,
      },
      create: {
        ticker,
        publishedAt: new Date(item.publishedAt),
        source: item.source,
        url: item.url,
        title: item.title,
        summary: item.summary,
        sentiment: null,
        tags: item.tags,
        rawJson: (item.raw || item) as object,
      },
    });
  }
}

export async function getNews(ticker: string, from: Date): Promise<NewsItem[]> {
  const rows = await prisma.stockNewsItem.findMany({
    where: {
      ticker,
      publishedAt: { gte: from },
    },
    orderBy: { publishedAt: "desc" },
    take: 100,
  });

  return rows.map((row) => ({
    ticker: row.ticker,
    title: row.title,
    source: row.source,
    publishedAt: row.publishedAt.toISOString(),
    url: row.url,
    summary: row.summary || undefined,
    tags: row.tags,
    significanceScore: 0,
    raw: row.rawJson as Record<string, unknown>,
  }));
}
