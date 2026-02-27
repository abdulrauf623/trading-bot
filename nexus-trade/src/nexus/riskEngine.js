import { clamp, isValidPrice } from "./utils";

const SYMBOL_SECTOR_MAP = {
  AAPL: "Technology",
  ADBE: "Technology",
  ADI: "Technology",
  AMD: "Technology",
  AMZN: "Consumer Discretionary",
  ANET: "Technology",
  AVGO: "Technology",
  BA: "Industrials",
  BAC: "Financials",
  BKNG: "Consumer Discretionary",
  C: "Financials",
  CAT: "Industrials",
  CRM: "Technology",
  COST: "Consumer Staples",
  CSCO: "Technology",
  CVX: "Energy",
  DE: "Industrials",
  DIS: "Communication Services",
  F: "Consumer Discretionary",
  GE: "Industrials",
  GOOGL: "Communication Services",
  GS: "Financials",
  HD: "Consumer Discretionary",
  IBM: "Technology",
  INTC: "Technology",
  JNJ: "Health Care",
  JPM: "Financials",
  KO: "Consumer Staples",
  LLY: "Health Care",
  MA: "Financials",
  META: "Communication Services",
  MRK: "Health Care",
  MSFT: "Technology",
  NFLX: "Communication Services",
  NKE: "Consumer Discretionary",
  NVDA: "Technology",
  ORCL: "Technology",
  PEP: "Consumer Staples",
  PFE: "Health Care",
  PG: "Consumer Staples",
  QCOM: "Technology",
  RTX: "Industrials",
  SCHW: "Financials",
  SNOW: "Technology",
  SPY: "Index",
  TSLA: "Consumer Discretionary",
  TXN: "Technology",
  UBER: "Industrials",
  UNH: "Health Care",
  UPS: "Industrials",
  V: "Financials",
  WFC: "Financials",
  WMT: "Consumer Staples",
  XLE: "Energy",
  XLF: "Financials",
  XLK: "Technology",
  XLP: "Consumer Staples",
  XLV: "Health Care",
  XLY: "Consumer Discretionary",
  XOM: "Energy",
};

function symbolSector(symbol) {
  return SYMBOL_SECTOR_MAP[symbol] || "Other";
}

function computeReturns(closes) {
  const out = [];
  for (let i = 1; i < closes.length; i += 1) {
    const prev = closes[i - 1];
    const curr = closes[i];
    if (!isValidPrice(prev) || !isValidPrice(curr)) continue;
    out.push(Math.log(curr / prev));
  }
  return out;
}

function mean(values) {
  if (!values.length) return 0;
  return values.reduce((sum, x) => sum + x, 0) / values.length;
}

function std(values) {
  if (values.length < 2) return 0;
  const m = mean(values);
  const v = values.reduce((sum, x) => sum + (x - m) ** 2, 0) / values.length;
  return Math.sqrt(v);
}

function correlation(a, b) {
  const n = Math.min(a.length, b.length);
  if (n < 20) return null;
  const xa = a.slice(-n);
  const xb = b.slice(-n);
  const ma = mean(xa);
  const mb = mean(xb);
  let num = 0;
  let da = 0;
  let db = 0;

  for (let i = 0; i < n; i += 1) {
    const aa = xa[i] - ma;
    const bb = xb[i] - mb;
    num += aa * bb;
    da += aa * aa;
    db += bb * bb;
  }

  const den = Math.sqrt(da * db);
  if (!Number.isFinite(den) || den === 0) return null;
  return num / den;
}

function annualizedVolatility(closes, lookback = 20) {
  const window = closes.slice(-(lookback + 1));
  const rets = computeReturns(window);
  if (!rets.length) return null;
  return std(rets) * Math.sqrt(252);
}

export function maxDrawdownFromEquity(equity = []) {
  if (!equity.length) return 0;
  let peak = equity[0]?.value || 0;
  let maxDd = 0;
  for (const point of equity) {
    if (point.value > peak) peak = point.value;
    if (peak > 0) {
      maxDd = Math.max(maxDd, (peak - point.value) / peak);
    }
  }
  return maxDd;
}

export function evaluateRiskV2({
  symbol,
  price,
  risk,
  portfolio,
  equityHistory,
  priceHistoryBySymbol,
  nowTs,
  cooldownUntilTs,
}) {
  if (!isValidPrice(price)) {
    return { ok: false, reason: "Invalid market price", hardStop: false };
  }

  if (cooldownUntilTs && nowTs < cooldownUntilTs) {
    return {
      ok: false,
      reason: `Cooldown active until ${new Date(cooldownUntilTs).toLocaleTimeString()}`,
      hardStop: false,
    };
  }

  const equity = portfolio.equity || 0;
  const dailyLossCap = equity * (risk.maxDailyLossPct / 100);
  if (portfolio.dailyPnL < -dailyLossCap) {
    return { ok: false, reason: "Max daily loss exceeded", hardStop: true };
  }

  if (portfolio.dailyTrades >= risk.maxTradesPerDay) {
    return { ok: false, reason: "Max trades per day reached", hardStop: false };
  }

  const maxDd = maxDrawdownFromEquity(equityHistory);
  if (maxDd > risk.maxDrawdownPct / 100) {
    return { ok: false, reason: "Max drawdown breached", hardStop: true };
  }

  const grossExposure = portfolio.positions.reduce((sum, row) => sum + row.marketValue, 0);
  const portfolioBudgetValue = equity * ((risk.portfolioMaxExposurePct ?? 100) / 100);
  const portfolioBudgetRemaining = Math.max(0, portfolioBudgetValue - grossExposure);
  if (portfolioBudgetRemaining <= 0) {
    return { ok: false, reason: "Portfolio risk budget exhausted", hardStop: false };
  }

  const currentExposure = portfolio.positions.find((row) => row.symbol === symbol)?.marketValue || 0;
  const openPositions = portfolio.positions.filter((row) => row.shares > 0).length;
  if (currentExposure <= 0 && openPositions >= (risk.maxOpenPositions ?? 999)) {
    return { ok: false, reason: "Max open positions reached", hardStop: false };
  }

  const allocationCap = equity * (risk.maxPositionPct / 100);
  const perSymbolBudgetCap = equity * ((risk.perSymbolRiskBudgetPct ?? 100) / 100);
  const positionBudget = Math.max(0, Math.min(allocationCap, perSymbolBudgetCap) - currentExposure);
  if (positionBudget <= 0) {
    return { ok: false, reason: "Position allocation cap reached", hardStop: false };
  }

  const sector = symbolSector(symbol);
  const sectorCapValue = equity * ((risk.sectorMaxExposurePct ?? 100) / 100);
  const sectorExposure = portfolio.positions
    .filter((row) => symbolSector(row.symbol) === sector)
    .reduce((sum, row) => sum + row.marketValue, 0);

  if (sectorExposure >= sectorCapValue) {
    return { ok: false, reason: `${sector} sector exposure cap reached`, hardStop: false };
  }

  const sectorBudget = Math.max(0, sectorCapValue - sectorExposure);
  const rawBudget = Math.min(positionBudget, sectorBudget, portfolioBudgetRemaining);
  if (rawBudget <= 0) {
    return { ok: false, reason: "No risk budget available", hardStop: false };
  }

  const ownHistory = priceHistoryBySymbol[symbol] || [];
  const ownReturns = computeReturns(ownHistory.map((bar) => bar.close));

  for (const row of portfolio.positions) {
    if (row.symbol === symbol) continue;
    const otherHistory = priceHistoryBySymbol[row.symbol] || [];
    const otherReturns = computeReturns(otherHistory.map((bar) => bar.close));
    const corr = correlation(ownReturns, otherReturns);
    if (corr == null) continue;
    if (Math.abs(corr) > (risk.maxCorrelation ?? 0.95)) {
      return {
        ok: false,
        reason: `Correlation cap breached vs ${row.symbol} (${corr.toFixed(2)})`,
        hardStop: false,
      };
    }
  }

  const vol = annualizedVolatility(ownHistory.map((bar) => bar.close), 20);
  const targetVol = (risk.targetVolatilityPct ?? 18) / 100;
  const volScale = vol && vol > 0 ? clamp(targetVol / vol, 0.3, 1.5) : 1;
  const maxBuyQty = Math.max(0, Math.floor((rawBudget / price) * volScale));

  if (maxBuyQty <= 0) {
    return { ok: false, reason: "Volatility-adjusted size is zero", hardStop: false };
  }

  return {
    ok: true,
    hardStop: false,
    maxBuyQty,
    meta: {
      sector,
      sectorExposure,
      sectorCapValue,
      grossExposure,
      portfolioBudgetValue,
      portfolioBudgetRemaining,
      maxDrawdown: maxDd,
      estimatedVolatility: vol,
      volScale,
    },
  };
}
