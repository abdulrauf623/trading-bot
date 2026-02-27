import {
  DataCoverage,
  DailyBar,
  FilingItem,
  FundamentalsDerived,
  LongTermScore,
  MetricExplain,
  NewsItem,
  ScoreBlock,
} from "@/lib/types/domain";
import { clamp, maxDrawdown, realizedVolFromCloses } from "@/lib/utils";

type MetricRule = {
  metric: string;
  value: number | null;
  threshold: string;
  weight: number;
  rationale: string;
  normalize: (v: number) => number;
};

function evaluateBlock(name: string, maxScore: number, rules: MetricRule[]): ScoreBlock {
  let availableWeight = 0;
  let weightedValue = 0;

  const metrics: MetricExplain[] = rules.map((rule) => {
    if (rule.value == null || !Number.isFinite(rule.value)) {
      return {
        metric: rule.metric,
        value: null,
        threshold: rule.threshold,
        weight: rule.weight,
        contribution: 0,
        rationale: `${rule.rationale} (missing data)`,
      };
    }

    const normalized = clamp(rule.normalize(rule.value), 0, 1);
    const contribution = normalized * rule.weight;
    availableWeight += rule.weight;
    weightedValue += contribution;

    return {
      metric: rule.metric,
      value: rule.value,
      threshold: rule.threshold,
      weight: rule.weight,
      contribution,
      rationale: rule.rationale,
    };
  });

  const score =
    availableWeight > 0
      ? (weightedValue / availableWeight) * maxScore
      : maxScore * 0.5;

  return {
    name,
    score: Number(score.toFixed(2)),
    maxScore,
    metrics,
  };
}

export function computeLongTermScore(input: {
  ticker: string;
  quotePrice: number | null;
  bars1y: DailyBar[];
  fundamentals: FundamentalsDerived;
  coverage: DataCoverage;
  filings: FilingItem[];
  news: NewsItem[];
}): LongTermScore {
  const { quotePrice, bars1y, fundamentals, filings, news } = input;

  const closes = bars1y.map((bar) => bar.c);
  const vol = realizedVolFromCloses(closes, 30);
  const dd = maxDrawdown(closes);

  const marketCap =
    quotePrice != null && fundamentals.sharesOutstanding != null
      ? quotePrice * fundamentals.sharesOutstanding
      : null;

  const peProxy =
    marketCap != null && fundamentals.netIncome != null && fundamentals.netIncome > 0
      ? marketCap / fundamentals.netIncome
      : null;
  const psProxy =
    marketCap != null && fundamentals.revenue != null && fundamentals.revenue > 0
      ? marketCap / fundamentals.revenue
      : null;

  fundamentals.peRatioProxy = peProxy;
  fundamentals.psRatioProxy = psProxy;

  const margin =
    fundamentals.netIncome != null && fundamentals.revenue != null && fundamentals.revenue !== 0
      ? fundamentals.netIncome / fundamentals.revenue
      : null;

  const businessQuality = evaluateBlock("Business quality", 30, [
    {
      metric: "Net margin",
      value: margin,
      threshold: ">= 10% good",
      weight: 0.4,
      rationale: "Sustained profitability generally indicates stronger business quality",
      normalize: (v) => (v + 0.05) / 0.25,
    },
    {
      metric: "Free cash flow proxy",
      value: fundamentals.freeCashFlowProxy,
      threshold: "> 0",
      weight: 0.3,
      rationale: "Positive free cash flow proxy supports business durability",
      normalize: (v) => (v > 0 ? 1 : 0),
    },
    {
      metric: "Operating income",
      value: fundamentals.operatingIncome,
      threshold: "> 0",
      weight: 0.3,
      rationale: "Operating profit reduces dependency on non-operating effects",
      normalize: (v) => (v > 0 ? 1 : 0),
    },
  ]);

  const financialHealth = evaluateBlock("Financial health", 25, [
    {
      metric: "Debt / Assets",
      value: fundamentals.debtToAssets ?? null,
      threshold: "<= 0.45",
      weight: 0.45,
      rationale: "Lower leverage improves resilience in downturns",
      normalize: (v) => (0.65 - v) / 0.65,
    },
    {
      metric: "Cash / Debt",
      value: fundamentals.cashToDebt ?? null,
      threshold: ">= 0.5",
      weight: 0.35,
      rationale: "Higher liquidity versus debt improves financial flexibility",
      normalize: (v) => v / 1.2,
    },
    {
      metric: "Liabilities growth control",
      value: fundamentals.liabilities ?? null,
      threshold: "contextual",
      weight: 0.2,
      rationale: "Large liabilities require stronger earnings support",
      normalize: () => 0.5,
    },
  ]);

  const growth = evaluateBlock("Growth", 25, [
    {
      metric: "Revenue CAGR (3Y)",
      value: fundamentals.revenueCagr3y ?? null,
      threshold: ">= 8%",
      weight: 0.6,
      rationale: "Consistent top-line growth is a long-term quality signal",
      normalize: (v) => (v + 0.05) / 0.2,
    },
    {
      metric: "Earnings trend",
      value: fundamentals.earningsTrend ?? null,
      threshold: ">= 5% avg",
      weight: 0.4,
      rationale: "Earnings trend should support revenue trend",
      normalize: (v) => (v + 0.1) / 0.25,
    },
  ]);

  const valuationAndMarket = evaluateBlock("Market / valuation sanity", 20, [
    {
      metric: "P/E proxy",
      value: peProxy,
      threshold: "< 35 generally safer",
      weight: 0.35,
      rationale: "Very high P/E can imply fragile expectations",
      normalize: (v) => (45 - v) / 35,
    },
    {
      metric: "P/S proxy",
      value: psProxy,
      threshold: "< 8 generally safer",
      weight: 0.25,
      rationale: "High sales multiples can compress sharply",
      normalize: (v) => (10 - v) / 8,
    },
    {
      metric: "1Y max drawdown",
      value: dd,
      threshold: "< 35% preferred",
      weight: 0.2,
      rationale: "Large drawdowns increase behavioral and risk pressure",
      normalize: (v) => (0.5 - v) / 0.5,
    },
    {
      metric: "30D realized volatility",
      value: vol,
      threshold: "< 35% preferred",
      weight: 0.2,
      rationale: "Excess short-term volatility can signal unstable conditions",
      normalize: (v) => (0.5 - v) / 0.45,
    },
  ]);

  const negativeNewsCount = news.filter((item) =>
    item.tags.some((tag) => ["lawsuit", "regulatory"].includes(tag))
  ).length;
  const hasRecent8k = filings.some((filing) => filing.formType === "8-K");

  const risks: string[] = [];
  if (vol != null && vol > 0.45) risks.push(`High short-term volatility (${(vol * 100).toFixed(1)}%).`);
  if (dd != null && dd > 0.45) risks.push(`Deep 1Y drawdown (${(dd * 100).toFixed(1)}%).`);
  if (negativeNewsCount > 0) risks.push(`${negativeNewsCount} recent negative regulatory/litigation items.`);
  if (hasRecent8k) risks.push("Recent 8-K filings indicate potentially material updates.");

  const positives: string[] = [];
  if ((fundamentals.revenueCagr3y ?? 0) > 0.08) positives.push(`Revenue CAGR is ${(fundamentals.revenueCagr3y! * 100).toFixed(1)}%.`);
  if ((fundamentals.freeCashFlowProxy ?? -1) > 0) positives.push("Free cash flow proxy is positive.");
  if ((fundamentals.cashToDebt ?? 0) > 0.5) positives.push(`Cash-to-debt ratio is ${(fundamentals.cashToDebt! * 100).toFixed(1)}%.`);

  const negatives: string[] = [];
  if ((fundamentals.debtToAssets ?? 0) > 0.55) negatives.push(`Debt-to-assets is elevated at ${(fundamentals.debtToAssets! * 100).toFixed(1)}%.`);
  if ((peProxy ?? 0) > 40) negatives.push(`P/E proxy looks stretched at ${peProxy?.toFixed(1)}.`);
  if ((fundamentals.earningsTrend ?? 0) < 0) negatives.push("Earnings trend is deteriorating.");

  const totalScore = Number(
    (
      businessQuality.score +
      financialHealth.score +
      growth.score +
      valuationAndMarket.score
    ).toFixed(2)
  );

  let recommendation: LongTermScore["recommendation"] = "Mixed";
  if (totalScore >= 70) recommendation = "Looks strong long-term";
  if (totalScore < 45) recommendation = "High risk / unclear";

  const whatWouldChangeMyMind = [
    "Sustained deterioration in revenue growth below 0% for 2+ reporting periods.",
    "Debt-to-assets rises above 65% without matching cash generation improvement.",
    "Multiple high-severity regulatory/litigation updates with no mitigation disclosures.",
  ];

  // Mark derived coverage for valuation proxies.
  input.coverage["P/E proxy"] = {
    available: peProxy != null,
    source: "Derived from price and SEC net income + shares",
    note: peProxy == null ? "Missing positive net income, shares, or current price" : undefined,
  };
  input.coverage["P/S proxy"] = {
    available: psProxy != null,
    source: "Derived from price and SEC revenue + shares",
    note: psProxy == null ? "Missing revenue, shares, or current price" : undefined,
  };

  return {
    totalScore,
    recommendation,
    blocks: [businessQuality, financialHealth, growth, valuationAndMarket],
    positives,
    negatives,
    risks,
    whatWouldChangeMyMind,
  };
}
