export type NewsWindow = "24h" | "7d" | "30d";
export type RecommendationLabel = "Looks strong long-term" | "Mixed" | "High risk / unclear";

export interface QuoteSnapshot {
  ticker: string;
  price: number;
  asOf: string;
  source: string;
}

export interface DailyBar {
  t: string;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export interface FilingItem {
  ticker: string;
  filedAt: string;
  formType: string;
  accession: string;
  url: string;
  title?: string;
  source: string;
}

export interface NewsItem {
  ticker: string;
  title: string;
  source: string;
  publishedAt: string;
  url: string;
  summary?: string;
  tags: string[];
  significanceScore: number;
  raw?: Record<string, unknown>;
}

export interface MetricExplain {
  metric: string;
  value: number | string | null;
  threshold: string;
  weight: number;
  contribution: number;
  rationale: string;
}

export interface ScoreBlock {
  name: string;
  score: number;
  maxScore: number;
  metrics: MetricExplain[];
}

export interface DataCoverage {
  [metric: string]: {
    available: boolean;
    source: string;
    note?: string;
  };
}

export interface LongTermScore {
  totalScore: number;
  recommendation: RecommendationLabel;
  blocks: ScoreBlock[];
  positives: string[];
  negatives: string[];
  risks: string[];
  whatWouldChangeMyMind: string[];
}

export interface SourceStatus {
  name: string;
  ok: boolean;
  message?: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  asOf: string;
  disclaimer: string;
  sourcesUsed: SourceStatus[];
  partial: boolean;
  data: T;
}

export interface FeedItem {
  ticker: string;
  score: number;
  returns: {
    m3: number | null;
    m6: number | null;
    m12: number | null;
  };
  realizedVol30d: number | null;
  maxDrawdown6m: number | null;
  avgVolume30d: number | null;
  explanation: string;
}

export interface FundamentalsDerived {
  revenue?: number | null;
  netIncome?: number | null;
  operatingIncome?: number | null;
  assets?: number | null;
  liabilities?: number | null;
  cash?: number | null;
  debt?: number | null;
  sharesOutstanding?: number | null;
  freeCashFlowProxy?: number | null;
  revenueCagr3y?: number | null;
  earningsTrend?: number | null;
  debtToAssets?: number | null;
  cashToDebt?: number | null;
  peRatioProxy?: number | null;
  psRatioProxy?: number | null;
}
