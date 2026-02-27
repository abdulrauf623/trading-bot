import { INITIAL_CAPITAL } from "./constants";
import { calcStd } from "./indicators";
import { buildMLForecast } from "./data";
import { getSignal } from "./strategies";

export function equityDrawdown(equity) {
  let peak = -Infinity;
  let maxDD = 0;
  for (const point of equity) {
    peak = Math.max(peak, point.value);
    const dd = peak ? (peak - point.value) / peak : 0;
    maxDD = Math.max(maxDD, dd);
  }
  return maxDD;
}

function annualizedSharpe(returns, riskFree = 0.02) {
  if (returns.length < 2) return 0;
  const dailyRf = riskFree / 252;
  const excess = returns.map((r) => r - dailyRf);
  const mean = excess.reduce((a, b) => a + b, 0) / excess.length;
  const std = calcStd(excess);
  if (!std) return 0;
  return (mean / std) * Math.sqrt(252);
}

function sortino(returns, riskFree = 0.02) {
  if (returns.length < 2) return 0;
  const dailyRf = riskFree / 252;
  const excess = returns.map((r) => r - dailyRf);
  const downside = excess.filter((r) => r < 0);
  if (!downside.length) return 0;
  const mean = excess.reduce((a, b) => a + b, 0) / excess.length;
  const dstd = calcStd(downside);
  if (!dstd) return 0;
  return (mean / dstd) * Math.sqrt(252);
}

export function runBacktest({ bars, symbol, strategy, params, initialCapital = INITIAL_CAPITAL }) {
  let cash = initialCapital;
  let shares = 0;
  let entryTs = null;
  let entryPrice = 0;
  const equity = [];
  const signals = [];
  const trades = [];

  for (let i = 60; i < bars.length; i += 1) {
    const windowBars = bars.slice(0, i + 1);
    const bar = bars[i];
    const signal = getSignal(strategy, params, windowBars);

    if (signal.action === "BUY" && shares === 0) {
      const qty = Math.floor(cash / bar.close);
      if (qty > 0) {
        shares = qty;
        cash -= qty * bar.close;
        entryTs = bar.ts;
        entryPrice = bar.close;
        signals.push({ ts: bar.ts, side: "BUY", price: bar.close });
      }
    }

    if (signal.action === "SELL" && shares > 0) {
      cash += shares * bar.close;
      const pnl = (bar.close - entryPrice) * shares;
      trades.push({
        entryTs,
        exitTs: bar.ts,
        entryPrice,
        exitPrice: bar.close,
        qty: shares,
        pnl,
        durationDays: Math.max(1, (bar.ts - entryTs) / (24 * 3600 * 1000)),
      });
      signals.push({ ts: bar.ts, side: "SELL", price: bar.close });
      shares = 0;
      entryTs = null;
      entryPrice = 0;
    }

    equity.push({ ts: bar.ts, value: cash + shares * bar.close });
  }

  const finalPrice = bars[bars.length - 1].close;
  const endingValue = cash + shares * finalPrice;
  const totalReturn = endingValue / initialCapital - 1;

  const eqReturns = [];
  for (let i = 1; i < equity.length; i += 1) {
    eqReturns.push(equity[i].value / equity[i - 1].value - 1);
  }

  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const grossProfits = wins.reduce((a, b) => a + b.pnl, 0);
  const grossLosses = Math.abs(losses.reduce((a, b) => a + b.pnl, 0));

  const metrics = {
    totalReturn,
    annualizedReturn: Math.pow(1 + totalReturn, 252 / Math.max(1, equity.length)) - 1,
    maxDrawdown: equityDrawdown(equity),
    sharpe: annualizedSharpe(eqReturns),
    sortino: sortino(eqReturns),
    totalTrades: trades.length,
    winRate: trades.length ? wins.length / trades.length : 0,
    profitFactor: grossLosses ? grossProfits / grossLosses : 0,
    avgTradeDurationDays: trades.length
      ? trades.reduce((a, b) => a + b.durationDays, 0) / trades.length
      : 0,
    expectancy: trades.length ? trades.reduce((a, b) => a + b.pnl, 0) / trades.length : 0,
    bestTrade: trades.length ? Math.max(...trades.map((t) => t.pnl)) : 0,
    worstTrade: trades.length ? Math.min(...trades.map((t) => t.pnl)) : 0,
  };

  return {
    symbol,
    strategy,
    signals,
    trades,
    equity,
    metrics,
    forecast: buildMLForecast(bars),
  };
}
