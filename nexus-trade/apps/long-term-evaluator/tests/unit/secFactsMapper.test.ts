import { describe, expect, it } from "vitest";
import { deriveFundamentalsFromCompanyFacts } from "@/lib/services/secFactsMapper";

const sampleFacts = {
  facts: {
    "us-gaap": {
      Revenues: {
        units: {
          USD: [
            { end: "2021-12-31", filed: "2022-02-01", val: 1000 },
            { end: "2022-12-31", filed: "2023-02-01", val: 1200 },
            { end: "2023-12-31", filed: "2024-02-01", val: 1400 },
          ],
        },
      },
      NetIncomeLoss: {
        units: {
          USD: [
            { end: "2021-12-31", filed: "2022-02-01", val: 120 },
            { end: "2022-12-31", filed: "2023-02-01", val: 140 },
            { end: "2023-12-31", filed: "2024-02-01", val: 170 },
          ],
        },
      },
      Assets: { units: { USD: [{ end: "2023-12-31", val: 2000 }] } },
      Liabilities: { units: { USD: [{ end: "2023-12-31", val: 900 }] } },
      CashAndCashEquivalentsAtCarryingValue: { units: { USD: [{ end: "2023-12-31", val: 400 }] } },
      LongTermDebtNoncurrent: { units: { USD: [{ end: "2023-12-31", val: 500 }] } },
      NetCashProvidedByUsedInOperatingActivities: { units: { USD: [{ end: "2023-12-31", val: 260 }] } },
      PaymentsToAcquirePropertyPlantAndEquipment: { units: { USD: [{ end: "2023-12-31", val: -100 }] } },
    },
    dei: {
      EntityCommonStockSharesOutstanding: {
        units: {
          shares: [{ end: "2023-12-31", val: 100 }],
        },
      },
    },
  },
};

describe("deriveFundamentalsFromCompanyFacts", () => {
  it("maps metrics and coverage with fallback tags", () => {
    const { derived, coverage } = deriveFundamentalsFromCompanyFacts(sampleFacts);

    expect(derived.revenue).toBe(1400);
    expect(derived.netIncome).toBe(170);
    expect(derived.debtToAssets).toBeCloseTo(0.25, 4);
    expect(derived.freeCashFlowProxy).toBe(160);
    expect(coverage["Revenue"].available).toBe(true);
  });
});
