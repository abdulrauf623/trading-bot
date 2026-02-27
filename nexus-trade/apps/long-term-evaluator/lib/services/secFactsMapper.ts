import { DataCoverage, FundamentalsDerived } from "@/lib/types/domain";

export type CompanyFacts = {
  facts?: Record<string, Record<string, { units?: Record<string, Array<{ end?: string; filed?: string; val?: number }> > }>>;
};

type MetricSpec = {
  key: keyof FundamentalsDerived;
  tags: string[];
  namespace: "us-gaap" | "dei";
  preferredUnits: string[];
  coverageLabel: string;
};

const METRIC_SPECS: MetricSpec[] = [
  {
    key: "revenue",
    namespace: "us-gaap",
    tags: [
      "Revenues",
      "RevenueFromContractWithCustomerExcludingAssessedTax",
      "SalesRevenueNet",
    ],
    preferredUnits: ["USD"],
    coverageLabel: "Revenue",
  },
  {
    key: "netIncome",
    namespace: "us-gaap",
    tags: ["NetIncomeLoss"],
    preferredUnits: ["USD"],
    coverageLabel: "Net Income",
  },
  {
    key: "operatingIncome",
    namespace: "us-gaap",
    tags: ["OperatingIncomeLoss"],
    preferredUnits: ["USD"],
    coverageLabel: "Operating Income",
  },
  {
    key: "assets",
    namespace: "us-gaap",
    tags: ["Assets"],
    preferredUnits: ["USD"],
    coverageLabel: "Total Assets",
  },
  {
    key: "liabilities",
    namespace: "us-gaap",
    tags: ["Liabilities"],
    preferredUnits: ["USD"],
    coverageLabel: "Total Liabilities",
  },
  {
    key: "cash",
    namespace: "us-gaap",
    tags: ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"],
    preferredUnits: ["USD"],
    coverageLabel: "Cash",
  },
  {
    key: "debt",
    namespace: "us-gaap",
    tags: ["LongTermDebtAndFinanceLeaseObligations", "LongTermDebtNoncurrent", "DebtCurrent"],
    preferredUnits: ["USD"],
    coverageLabel: "Debt",
  },
  {
    key: "sharesOutstanding",
    namespace: "dei",
    tags: ["EntityCommonStockSharesOutstanding"],
    preferredUnits: ["shares"],
    coverageLabel: "Shares Outstanding",
  },
];

const OCF_TAGS = ["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"];
const CAPEX_TAGS = ["PaymentsToAcquirePropertyPlantAndEquipment", "CapitalExpendituresIncurredButNotYetPaid"];

function parseDate(value?: string): number {
  if (!value) return 0;
  const ts = new Date(value).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

function getSeriesByTag(
  facts: CompanyFacts,
  namespace: "us-gaap" | "dei",
  tag: string,
  preferredUnits: string[]
): Array<{ end: string; filed: string; val: number }> {
  const node = facts.facts?.[namespace]?.[tag];
  if (!node?.units) return [];

  for (const unit of preferredUnits) {
    const arr = node.units[unit];
    if (Array.isArray(arr) && arr.length) {
      return arr
        .filter((row) => Number.isFinite(row.val))
        .map((row) => ({
          end: row.end || row.filed || "",
          filed: row.filed || row.end || "",
          val: Number(row.val),
        }))
        .sort((a, b) => parseDate(a.end) - parseDate(b.end));
    }
  }

  const firstUnit = Object.values(node.units)[0];
  if (!Array.isArray(firstUnit)) return [];

  return firstUnit
    .filter((row) => Number.isFinite(row.val))
    .map((row) => ({
      end: row.end || row.filed || "",
      filed: row.filed || row.end || "",
      val: Number(row.val),
    }))
    .sort((a, b) => parseDate(a.end) - parseDate(b.end));
}

function pickBestSeries(
  facts: CompanyFacts,
  namespace: "us-gaap" | "dei",
  tags: string[],
  preferredUnits: string[]
): Array<{ end: string; filed: string; val: number }> {
  for (const tag of tags) {
    const series = getSeriesByTag(facts, namespace, tag, preferredUnits);
    if (series.length) return series;
  }
  return [];
}

function latestValue(series: Array<{ val: number }>): number | null {
  if (!series.length) return null;
  return series[series.length - 1].val;
}

function annualPoints(series: Array<{ end: string; val: number }>, years = 4): Array<{ end: string; val: number }> {
  if (!series.length) return [];
  const byYear = new Map<number, { end: string; val: number }>();

  for (const item of series) {
    const year = new Date(item.end).getUTCFullYear();
    if (!Number.isFinite(year)) continue;
    byYear.set(year, item);
  }

  return Array.from(byYear.entries())
    .sort(([a], [b]) => a - b)
    .map(([, value]) => value)
    .slice(-years);
}

function cagrFromSeries(series: Array<{ end: string; val: number }>): number | null {
  const pts = annualPoints(series, 4);
  if (pts.length < 2) return null;

  const first = pts[0].val;
  const last = pts[pts.length - 1].val;
  const years = pts.length - 1;

  if (first <= 0 || last <= 0 || years <= 0) return null;
  return Math.pow(last / first, 1 / years) - 1;
}

function growthTrend(series: Array<{ end: string; val: number }>): number | null {
  const pts = annualPoints(series, 4);
  if (pts.length < 2) return null;

  const changes: number[] = [];
  for (let i = 1; i < pts.length; i += 1) {
    const prev = pts[i - 1].val;
    const curr = pts[i].val;
    if (prev === 0) continue;
    changes.push((curr - prev) / Math.abs(prev));
  }

  if (!changes.length) return null;
  return changes.reduce((a, b) => a + b, 0) / changes.length;
}

export function deriveFundamentalsFromCompanyFacts(facts: CompanyFacts): {
  derived: FundamentalsDerived;
  coverage: DataCoverage;
} {
  const derived: FundamentalsDerived = {};
  const coverage: DataCoverage = {};

  const seriesMap: Record<string, Array<{ end: string; filed: string; val: number }>> = {};

  for (const spec of METRIC_SPECS) {
    const series = pickBestSeries(facts, spec.namespace, spec.tags, spec.preferredUnits);
    seriesMap[spec.key] = series;

    const value = latestValue(series);
    derived[spec.key] = value;

    coverage[spec.coverageLabel] = {
      available: value != null,
      source: "SEC companyfacts",
      note: value == null ? `Missing tags: ${spec.tags.join(", ")}` : undefined,
    };
  }

  const ocfSeries = pickBestSeries(facts, "us-gaap", OCF_TAGS, ["USD"]);
  const capexSeries = pickBestSeries(facts, "us-gaap", CAPEX_TAGS, ["USD"]);

  const ocf = latestValue(ocfSeries);
  const capex = latestValue(capexSeries);

  if (ocf != null && capex != null) {
    derived.freeCashFlowProxy = ocf - Math.abs(capex);
  } else {
    derived.freeCashFlowProxy = null;
  }

  coverage["Free Cash Flow Proxy"] = {
    available: derived.freeCashFlowProxy != null,
    source: "SEC companyfacts",
    note: derived.freeCashFlowProxy == null ? "Needs both operating cash flow and capex tags" : undefined,
  };

  const assets = derived.assets;
  const liabilities = derived.liabilities;
  const debt = derived.debt;
  const cash = derived.cash;

  derived.debtToAssets = assets && debt != null ? debt / assets : null;
  derived.cashToDebt = debt && debt > 0 && cash != null ? cash / debt : null;

  derived.revenueCagr3y = cagrFromSeries(seriesMap.revenue || []);
  derived.earningsTrend = growthTrend(seriesMap.netIncome || []);

  coverage["Revenue CAGR 3Y"] = {
    available: derived.revenueCagr3y != null,
    source: "Derived from SEC companyfacts",
  };

  coverage["Earnings Trend"] = {
    available: derived.earningsTrend != null,
    source: "Derived from SEC companyfacts",
  };

  return { derived, coverage };
}
