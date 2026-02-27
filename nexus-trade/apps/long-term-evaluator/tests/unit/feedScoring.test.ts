import { describe, expect, it } from "vitest";
import { scoreWellPerformingStock } from "@/lib/scoring/feedScoring";
import { DailyBar } from "@/lib/types/domain";

function makeBars(days: number, startPrice: number, dailyDrift = 0.001): DailyBar[] {
  const out: DailyBar[] = [];
  let price = startPrice;

  for (let i = 0; i < days; i += 1) {
    const ts = new Date(Date.UTC(2024, 0, 1 + i)).toISOString();
    const open = price;
    price = price * (1 + dailyDrift);

    out.push({
      t: ts,
      o: open,
      h: price * 1.01,
      l: open * 0.99,
      c: price,
      v: 2_000_000,
    });
  }

  return out;
}

describe("scoreWellPerformingStock", () => {
  it("scores a strong trending liquid stock higher", () => {
    const bars = makeBars(300, 100, 0.002);
    const result = scoreWellPerformingStock("TEST", bars);

    expect(result.score).toBeGreaterThan(60);
    expect(result.returns.m12).not.toBeNull();
    expect(result.avgVolume30d).toBeGreaterThan(0);
  });

  it("returns a score even with partial history", () => {
    const bars = makeBars(40, 50, 0.0005);
    const result = scoreWellPerformingStock("TEST", bars);

    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
  });
});
