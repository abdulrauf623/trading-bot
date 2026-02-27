import { describe, expect, it } from "vitest";
import { computeLongTermScore } from "@/lib/scoring/longTermScoring";
import { DataCoverage, DailyBar } from "@/lib/types/domain";

function makeBars(): DailyBar[] {
  const bars: DailyBar[] = [];
  let price = 100;
  for (let i = 0; i < 260; i += 1) {
    const t = new Date(Date.UTC(2024, 0, i + 1)).toISOString();
    const o = price;
    price = price * 1.001;
    bars.push({ t, o, h: price * 1.01, l: o * 0.99, c: price, v: 2_000_000 });
  }
  return bars;
}

describe("computeLongTermScore", () => {
  it("returns explainable score blocks and recommendation", () => {
    const coverage: DataCoverage = {};

    const result = computeLongTermScore({
      ticker: "TEST",
      quotePrice: 200,
      bars1y: makeBars(),
      fundamentals: {
        revenue: 1000,
        netIncome: 180,
        operatingIncome: 220,
        assets: 2000,
        liabilities: 800,
        cash: 500,
        debt: 400,
        sharesOutstanding: 100,
        freeCashFlowProxy: 120,
        revenueCagr3y: 0.12,
        earningsTrend: 0.1,
        debtToAssets: 0.2,
        cashToDebt: 1.2,
      },
      coverage,
      filings: [],
      news: [],
    });

    expect(result.blocks.length).toBe(4);
    expect(result.totalScore).toBeGreaterThan(0);
    expect(["Looks strong long-term", "Mixed", "High risk / unclear"]).toContain(result.recommendation);
  });
});
