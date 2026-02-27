import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    evaluationResult: {
      create: vi.fn().mockResolvedValue(undefined),
    },
  },
}));

vi.mock("@/lib/services/marketDataService", () => ({
  getPricePackage: vi.fn().mockResolvedValue({
    quote: { ticker: "AAPL", price: 180, asOf: new Date().toISOString(), source: "Alpaca" },
    bars: Array.from({ length: 260 }, (_, i) => {
      const base = 100 + i * 0.2;
      return {
        t: new Date(Date.UTC(2024, 0, i + 1)).toISOString(),
        o: base,
        h: base * 1.01,
        l: base * 0.99,
        c: base,
        v: 1_800_000,
      };
    }),
    sources: [{ name: "Alpaca market data", ok: true }],
    partial: false,
  }),
}));

vi.mock("@/lib/services/fundamentalsService", () => ({
  getFundamentalsForTicker: vi.fn().mockResolvedValue({
    cik: "0000320193",
    companyName: "Apple Inc.",
    factsJson: {},
    derived: {
      revenue: 1000,
      netIncome: 160,
      operatingIncome: 200,
      assets: 1800,
      liabilities: 900,
      cash: 400,
      debt: 350,
      sharesOutstanding: 100,
      freeCashFlowProxy: 120,
      revenueCagr3y: 0.1,
      earningsTrend: 0.08,
      debtToAssets: 0.19,
      cashToDebt: 1.14,
    },
    coverage: {},
    sources: [{ name: "SEC companyfacts", ok: true }],
    partial: false,
  }),
}));

vi.mock("@/lib/services/filingService", () => ({
  getFilingsForTicker: vi.fn().mockResolvedValue({
    filings: [
      {
        ticker: "AAPL",
        filedAt: new Date().toISOString(),
        formType: "10-Q",
        accession: "0000000000-24-000001",
        url: "https://www.sec.gov/example",
        source: "SEC",
      },
    ],
    cik: "0000320193",
    companyName: "Apple Inc.",
    sources: [{ name: "SEC submissions", ok: true }],
    partial: false,
  }),
}));

vi.mock("@/lib/services/newsService", () => ({
  getNewsForTicker: vi.fn().mockResolvedValue({
    items: [
      {
        ticker: "AAPL",
        title: "Apple reports earnings",
        source: "Google News RSS",
        publishedAt: new Date().toISOString(),
        url: "https://example.com/news",
        summary: "Sample",
        tags: ["earnings"],
        significanceScore: 0.8,
      },
    ],
    sources: [{ name: "Google News RSS", ok: true }],
    partial: false,
  }),
}));

import { evaluateTickerLongTerm } from "@/lib/services/evaluationService";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("evaluateTickerLongTerm integration", () => {
  it("returns a structured explainable evaluation payload", async () => {
    const result = await evaluateTickerLongTerm("AAPL", "7d");

    expect(result.ticker).toBe("AAPL");
    expect(result.score.totalScore).toBeGreaterThan(0);
    expect(result.filings.length).toBeGreaterThan(0);
    expect(result.news.length).toBeGreaterThan(0);
    expect(result.sources.length).toBeGreaterThan(0);
    expect(result.dataCoverage["Latest Quote"].available).toBe(true);
  });
});
