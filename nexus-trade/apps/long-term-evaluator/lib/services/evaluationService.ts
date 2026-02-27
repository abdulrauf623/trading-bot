import { prisma } from "@/lib/prisma";
import { DISCLAIMER_TEXT } from "@/lib/constants";
import { computeLongTermScore } from "@/lib/scoring/longTermScoring";
import { getFilingsForTicker } from "@/lib/services/filingService";
import { getFundamentalsForTicker } from "@/lib/services/fundamentalsService";
import { getPricePackage } from "@/lib/services/marketDataService";
import { getNewsForTicker } from "@/lib/services/newsService";
import { DataCoverage, NewsWindow, SourceStatus } from "@/lib/types/domain";
import { parseNewsWindow, toWindowStart } from "@/lib/utils";

export async function evaluateTickerLongTerm(tickerInput: string, newsWindowInput: string | null) {
  const ticker = tickerInput.toUpperCase();
  const newsWindow = parseNewsWindow(newsWindowInput);
  const fromDate = toWindowStart(newsWindow);

  const sources: SourceStatus[] = [];

  const price = await getPricePackage(ticker);
  sources.push(...price.sources);

  const fundamentals = await getFundamentalsForTicker(ticker);
  sources.push(...fundamentals.sources);

  const filings = await getFilingsForTicker(ticker, 20);
  sources.push(...filings.sources);

  const news = await getNewsForTicker(ticker, fromDate, price.bars);
  sources.push(...news.sources);

  const coverage: DataCoverage = {
    ...fundamentals.coverage,
    "Latest Quote": {
      available: price.quote != null,
      source: "Alpaca market data",
      note: price.quote == null ? "Quote unavailable" : undefined,
    },
    "1Y Bars": {
      available: price.bars.length > 200,
      source: "Alpaca market data",
      note: price.bars.length > 200 ? undefined : "Insufficient 1Y bars",
    },
    "Recent Filings": {
      available: filings.filings.length > 0,
      source: "SEC submissions",
      note: filings.filings.length > 0 ? undefined : "No filings fetched",
    },
    "Recent News": {
      available: news.items.length > 0,
      source: "RSS/News sources",
      note: news.items.length > 0 ? undefined : "No news in selected window",
    },
  };

  const score = computeLongTermScore({
    ticker,
    quotePrice: price.quote?.price ?? null,
    bars1y: price.bars,
    fundamentals: fundamentals.derived,
    coverage,
    filings: filings.filings,
    news: news.items,
  });

  const explanationMd = [
    `# ${ticker} long-term evaluation`,
    "",
    `Recommendation: **${score.recommendation}**`,
    `Total score: **${score.totalScore}/100**`,
    "",
    "## Why",
    ...score.positives.map((x) => `- ✅ ${x}`),
    ...score.negatives.map((x) => `- ⚠️ ${x}`),
    ...score.risks.map((x) => `- 🛑 ${x}`),
    "",
    "## What would change my mind?",
    ...score.whatWouldChangeMyMind.map((x) => `- ${x}`),
    "",
    `_${DISCLAIMER_TEXT}_`,
  ].join("\n");

  await prisma.evaluationResult.create({
    data: {
      ticker,
      asOf: new Date(),
      scoreJson: score as unknown as object,
      explanationMd,
      dataCoverageJson: coverage as unknown as object,
      sourcesUsedJson: sources as unknown as object,
    },
  });

  const partial = price.partial || fundamentals.partial || filings.partial || news.partial;

  return {
    ticker,
    profile: {
      companyName: fundamentals.companyName || filings.companyName || null,
      cik: fundamentals.cik || filings.cik || null,
    },
    quote: price.quote,
    score,
    valuationSanityCheck: {
      peProxy: fundamentals.derived.peRatioProxy ?? null,
      psProxy: fundamentals.derived.psRatioProxy ?? null,
      debtToAssets: fundamentals.derived.debtToAssets ?? null,
      cashToDebt: fundamentals.derived.cashToDebt ?? null,
    },
    keyRisks: score.risks,
    why: {
      positives: score.positives,
      negatives: score.negatives,
      whatWouldChangeMyMind: score.whatWouldChangeMyMind,
    },
    filings: filings.filings.slice(0, 10),
    news: news.items.slice(0, 30),
    dataCoverage: coverage,
    formulas: {
      note: "All scores are deterministic and threshold-based. Missing metrics are excluded from block denominators to avoid implicit penalties.",
      blocks: score.blocks,
    },
    partial,
    sources,
    newsWindow,
  };
}

export async function getTickerNews(tickerInput: string, newsWindowInput: string | null) {
  const ticker = tickerInput.toUpperCase();
  const newsWindow: NewsWindow = parseNewsWindow(newsWindowInput);
  const fromDate = toWindowStart(newsWindow);
  const price = await getPricePackage(ticker);
  const news = await getNewsForTicker(ticker, fromDate, price.bars);

  return {
    ticker,
    newsWindow,
    items: news.items,
    partial: news.partial || price.partial,
    sources: [...price.sources, ...news.sources],
  };
}

export async function getTickerFilings(tickerInput: string, limit: number) {
  const ticker = tickerInput.toUpperCase();
  const filings = await getFilingsForTicker(ticker, limit);

  return {
    ticker,
    cik: filings.cik,
    companyName: filings.companyName,
    items: filings.filings,
    partial: filings.partial,
    sources: filings.sources,
  };
}
