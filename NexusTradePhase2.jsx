import React, { useEffect, useRef, useState } from "react";
import * as d3 from "d3";

const SYMBOLS = [
  "AAPL",
  "MSFT",
  "NVDA",
  "AMZN",
  "GOOGL",
  "META",
  "TSLA",
  "JPM",
  "XOM",
  "KO",
  "PEP",
  "SPY",
];

const STRATEGIES = [
  "SMA Crossover",
  "RSI Mean Reversion",
  "Bollinger Bounce",
  "MACD Momentum",
  "Mean Reversion Z-Score",
  "VWAP Reversion",
  "ML Multi-Factor",
];

const MODE_OPTIONS = ["Backtest", "Paper Trade", "Live Trade"];
const REPLAY_SPEEDS = [1, 10, 100];

const BOT_STATES = {
  IDLE: "IDLE",
  RUNNING: "RUNNING",
  PAUSED: "PAUSED",
  STOPPED: "STOPPED",
};

const DEFAULT_RISK = {
  maxPositionPct: 25,
  maxDailyLossPct: 3,
  maxDrawdownPct: 15,
  maxTradesPerDay: 10,
  stopLossPct: 5,
  takeProfitPct: 10,
  trailingStopPct: 3,
};

const DEFAULT_PARAMS = {
  smaShort: 20,
  smaLong: 50,
  rsiPeriod: 14,
  rsiOversold: 30,
  rsiOverbought: 70,
  bbPeriod: 20,
  bbStd: 2,
  macdFast: 12,
  macdSlow: 26,
  macdSignal: 9,
  zLookback: 30,
  zEntry: 2,
  zExit: 0,
  vwapEntryDevPct: 1,
  vwapExitDevPct: 0.5,
  volumeMult: 1.5,
  mlPredThreshold: 0.004,
  mlMinConfidence: 0.55,
};

const INITIAL_CAPITAL = 50_000;

function clamp(n, min, max) {
  return Math.max(min, Math.min(max, n));
}

function formatMoney(n) {
  return `$${n.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function formatPct(n) {
  return `${(n * 100).toFixed(2)}%`;
}

function calcSMA(values, period) {
  if (values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

function calcEMA(values, period, prevEma = null) {
  if (values.length === 0) return null;
  const k = 2 / (period + 1);
  if (prevEma == null) return calcSMA(values, Math.min(period, values.length));
  return values[values.length - 1] * k + prevEma * (1 - k);
}

function calcRSI(closes, period) {
  if (closes.length <= period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i += 1) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  if (losses === 0) return 100;
  const rs = gains / losses;
  return 100 - 100 / (1 + rs);
}

function calcStd(values) {
  if (!values.length) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const varSum = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(varSum);
}

function calcMACD(closes, fast, slow, signalPeriod) {
  if (closes.length < slow + signalPeriod) {
    return { macd: null, signal: null, hist: null };
  }
  let emaFast = null;
  let emaSlow = null;
  const macdSeries = [];
  for (let i = 0; i < closes.length; i += 1) {
    emaFast = calcEMA(closes.slice(0, i + 1), fast, emaFast);
    emaSlow = calcEMA(closes.slice(0, i + 1), slow, emaSlow);
    macdSeries.push((emaFast ?? 0) - (emaSlow ?? 0));
  }
  let signal = null;
  for (let i = 0; i < macdSeries.length; i += 1) {
    signal = calcEMA(macdSeries.slice(0, i + 1), signalPeriod, signal);
  }
  const macd = macdSeries[macdSeries.length - 1];
  const hist = macd - (signal ?? 0);
  return { macd, signal, hist };
}

function calcBollinger(closes, period, stdDev) {
  if (closes.length < period) {
    return { mid: null, upper: null, lower: null, bandwidth: null };
  }
  const window = closes.slice(-period);
  const mid = calcSMA(closes, period);
  const s = calcStd(window);
  const upper = mid + stdDev * s;
  const lower = mid - stdDev * s;
  const bandwidth = mid ? (upper - lower) / mid : null;
  return { mid, upper, lower, bandwidth };
}

function calcVWAP(bars) {
  if (!bars.length) return null;
  let pv = 0;
  let vol = 0;
  for (const b of bars) {
    const tp = (b.high + b.low + b.close) / 3;
    pv += tp * b.volume;
    vol += b.volume;
  }
  return vol ? pv / vol : null;
}

function generateSyntheticBars({ symbol, days = 600, seed = 42 }) {
  const bars = [];
  const start = new Date();
  start.setDate(start.getDate() - days);
  let s = seed + symbol.split("").reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };

  let price = 60 + rand() * 240;
  let volBase = 700_000 + rand() * 4_000_000;

  for (let i = 0; i < days; i += 1) {
    const date = new Date(start);
    date.setDate(start.getDate() + i);

    const regime = i % 120 < 40 ? -0.0005 : i % 120 < 80 ? 0.0008 : 0.0002;
    const sigma = 0.012 + rand() * 0.018;
    const shock = rand() < 0.03 ? (rand() - 0.5) * 0.12 : 0;

    const ret = regime + sigma * (rand() - 0.5) + shock;
    const open = price;
    const close = Math.max(1, open * (1 + ret));
    const intradayRange = Math.max(0.002, sigma * (1.2 + rand()));
    const high = Math.max(open, close) * (1 + intradayRange * (0.4 + rand()));
    const low = Math.min(open, close) * (1 - intradayRange * (0.4 + rand()));

    const eventVol = rand() < 0.08 ? 1.8 + rand() * 1.8 : 0.8 + rand() * 0.7;
    const volume = Math.floor(volBase * eventVol * (0.8 + rand() * 0.4));

    bars.push({
      ts: date.getTime(),
      open,
      high,
      low,
      close,
      volume,
    });

    price = close;
    volBase *= 0.9995 + rand() * 0.001;
  }

  return bars;
}

function equityDrawdown(equity) {
  let peak = -Infinity;
  let maxDD = 0;
  for (const p of equity) {
    peak = Math.max(peak, p.value);
    const dd = peak ? (peak - p.value) / peak : 0;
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

function buildMLForecast(bars, horizon = 20) {
  if (bars.length < 120) return [];
  const closes = bars.map((b) => b.close);
  const lastClose = closes[closes.length - 1];
  const r1 = Math.log(closes[closes.length - 1] / closes[closes.length - 2]);
  const r5 = Math.log(closes[closes.length - 1] / closes[closes.length - 6]);
  const r10 = Math.log(closes[closes.length - 1] / closes[closes.length - 11]);
  const vol21 = calcStd(
    closes.slice(-22).map((c, i, arr) => (i === 0 ? 0 : Math.log(c / arr[i - 1])))
  );

  const drift = 0.55 * r1 + 0.3 * (r5 / 5) + 0.15 * (r10 / 10);
  const uncertainty = clamp(vol21 * 1.2, 0.004, 0.06);

  const forecast = [];
  let level = lastClose;
  for (let i = 1; i <= horizon; i += 1) {
    level = level * (1 + drift * Math.exp(-i / 18));
    const decay = Math.exp(-i / 30);
    const conf = clamp(0.8 * decay, 0.35, 0.8);
    const cone = level * uncertainty * Math.sqrt(i);
    const t = bars[bars.length - 1].ts + i * 24 * 3600 * 1000;
    forecast.push({
      ts: t,
      mid: level,
      upper: level + cone,
      lower: Math.max(0.01, level - cone),
      confidence: conf,
    });
  }
  return forecast;
}

function getSignal(strategy, params, bars) {
  if (bars.length < 60) return { action: "HOLD", reason: "Warmup" };
  const closes = bars.map((b) => b.close);
  const volumes = bars.map((b) => b.volume);

  const close = closes[closes.length - 1];
  const prevClose = closes[closes.length - 2];

  if (strategy === "SMA Crossover") {
    const s1 = calcSMA(closes.slice(0, -1), params.smaShort);
    const l1 = calcSMA(closes.slice(0, -1), params.smaLong);
    const s2 = calcSMA(closes, params.smaShort);
    const l2 = calcSMA(closes, params.smaLong);
    if ([s1, l1, s2, l2].some((v) => v == null)) return { action: "HOLD", reason: "SMA warmup" };
    if (s1 <= l1 && s2 > l2) return { action: "BUY", reason: "Golden cross" };
    if (s1 >= l1 && s2 < l2) return { action: "SELL", reason: "Death cross" };
    return { action: "HOLD", reason: "No crossover" };
  }

  if (strategy === "RSI Mean Reversion") {
    const rsiPrev = calcRSI(closes.slice(0, -1), params.rsiPeriod);
    const rsi = calcRSI(closes, params.rsiPeriod);
    if (rsiPrev == null || rsi == null) return { action: "HOLD", reason: "RSI warmup" };
    if (rsiPrev < params.rsiOversold && rsi >= params.rsiOversold) {
      return { action: "BUY", reason: `RSI rebound ${rsi.toFixed(1)}` };
    }
    if (rsiPrev > params.rsiOverbought && rsi <= params.rsiOverbought) {
      return { action: "SELL", reason: `RSI rollover ${rsi.toFixed(1)}` };
    }
    return { action: "HOLD", reason: `RSI ${rsi.toFixed(1)}` };
  }

  if (strategy === "Bollinger Bounce") {
    const bb = calcBollinger(closes, params.bbPeriod, params.bbStd);
    const rsi = calcRSI(closes, params.rsiPeriod);
    if (!bb.lower || !bb.upper || rsi == null) return { action: "HOLD", reason: "BB warmup" };
    if (close <= bb.lower && rsi < 35) return { action: "BUY", reason: "Lower band bounce setup" };
    if (close >= bb.upper && rsi > 65) return { action: "SELL", reason: "Upper band reversion" };
    return { action: "HOLD", reason: "No BB trigger" };
  }

  if (strategy === "MACD Momentum") {
    const prev = calcMACD(closes.slice(0, -1), params.macdFast, params.macdSlow, params.macdSignal);
    const cur = calcMACD(closes, params.macdFast, params.macdSlow, params.macdSignal);
    if (prev.macd == null || cur.macd == null || prev.signal == null || cur.signal == null) {
      return { action: "HOLD", reason: "MACD warmup" };
    }
    const prevHist = prev.hist ?? 0;
    const curHist = cur.hist ?? 0;
    if (prev.macd <= prev.signal && cur.macd > cur.signal && curHist > 0) {
      const tag = cur.macd < 0 ? "Strong bullish crossover below zero" : "Bullish crossover";
      return { action: "BUY", reason: tag };
    }
    if (prev.macd >= prev.signal && cur.macd < cur.signal && curHist < 0) {
      return { action: "SELL", reason: "Bearish MACD crossover" };
    }
    return { action: "HOLD", reason: "No MACD trigger" };
  }

  if (strategy === "Mean Reversion Z-Score") {
    const lookback = params.zLookback;
    if (closes.length < lookback + 1) return { action: "HOLD", reason: "Z-score warmup" };
    const window = closes.slice(-lookback);
    const mean = window.reduce((a, b) => a + b, 0) / window.length;
    const std = calcStd(window);
    if (!std) return { action: "HOLD", reason: "Flat series" };
    const z = (close - mean) / std;
    if (z < -params.zEntry) return { action: "BUY", reason: `Z-score ${z.toFixed(2)} low` };
    if (z > params.zEntry) return { action: "SELL", reason: `Z-score ${z.toFixed(2)} high` };
    if (Math.abs(z) <= params.zExit) return { action: "SELL", reason: `Mean reached (z=${z.toFixed(2)})` };
    return { action: "HOLD", reason: `Z-score ${z.toFixed(2)}` };
  }

  if (strategy === "VWAP Reversion") {
    const vwap = calcVWAP(bars.slice(-Math.min(60, bars.length)));
    const volAvg = calcSMA(volumes, 20);
    const relVol = volAvg ? bars[bars.length - 1].volume / volAvg : 1;
    if (!vwap || !volAvg) return { action: "HOLD", reason: "VWAP warmup" };
    const dev = (close - vwap) / vwap;
    if (dev <= -params.vwapEntryDevPct / 100 && relVol >= params.volumeMult) {
      return { action: "BUY", reason: `VWAP discount ${formatPct(dev)}` };
    }
    if (dev >= params.vwapExitDevPct / 100 || (prevClose < vwap && close >= vwap)) {
      return { action: "SELL", reason: `VWAP reversion ${formatPct(dev)}` };
    }
    return { action: "HOLD", reason: `VWAP dev ${formatPct(dev)}` };
  }

  if (strategy === "ML Multi-Factor") {
    if (bars.length < 120) return { action: "HOLD", reason: "ML warmup" };
    const r1 = Math.log(closes[closes.length - 1] / closes[closes.length - 2]);
    const r5 = Math.log(closes[closes.length - 1] / closes[closes.length - 6]);
    const r10 = Math.log(closes[closes.length - 1] / closes[closes.length - 11]);
    const vol = calcStd(
      closes.slice(-21).map((c, i, arr) => (i === 0 ? 0 : Math.log(c / arr[i - 1])))
    );
    const rsi = calcRSI(closes, 14) ?? 50;
    const macd = calcMACD(closes, 12, 26, 9).hist ?? 0;
    const sma20 = calcSMA(closes, 20) ?? close;
    const z = calcStd(closes.slice(-20)) ? (close - sma20) / calcStd(closes.slice(-20)) : 0;

    const predictedRet =
      0.35 * r1 +
      0.25 * (r5 / 5) +
      0.2 * (r10 / 10) +
      0.1 * (macd / Math.max(1, Math.abs(macd) + 1)) -
      0.1 * (z / 3);

    const conf = clamp(1 - vol * 25 - Math.abs(rsi - 50) / 120, 0.25, 0.9);

    if (predictedRet > params.mlPredThreshold && conf > params.mlMinConfidence) {
      return {
        action: "BUY",
        reason: `ML +${formatPct(predictedRet)} conf ${(conf * 100).toFixed(0)}%`,
      };
    }
    if (predictedRet < -params.mlPredThreshold) {
      return {
        action: "SELL",
        reason: `ML ${formatPct(predictedRet)} conf ${(conf * 100).toFixed(0)}%`,
      };
    }
    return {
      action: "HOLD",
      reason: `ML flat ${formatPct(predictedRet)} conf ${(conf * 100).toFixed(0)}%`,
    };
  }

  return { action: "HOLD", reason: "Unknown strategy" };
}

class SimulatedExchange {
  constructor({ initialCash = INITIAL_CAPITAL, slippageBps = 5, feePerShare = 0 }) {
    this.cash = initialCash;
    this.positions = {};
    this.orders = [];
    this.fills = [];
    this.equityHistory = [];
    this.orderSeq = 1;
    this.slippageBps = slippageBps;
    this.feePerShare = feePerShare;
    this.secFee = 0.0000278;
    this.tafFee = 0.000166;
    this.dailyPnL = 0;
    this.dailyTrades = 0;
    this.currentDay = null;
  }

  submitOrder(order) {
    const id = `ORD-${this.orderSeq}`;
    this.orderSeq += 1;
    const normalized = {
      id,
      status: "PENDING",
      createdAt: Date.now(),
      updatedAt: Date.now(),
      type: order.type || "MARKET",
      side: order.side,
      symbol: order.symbol,
      qty: Math.max(1, Math.floor(order.qty)),
      limitPrice: order.limitPrice ?? null,
      stopPrice: order.stopPrice ?? null,
      trailingPct: order.trailingPct ?? null,
      trailAnchor: null,
      clientTag: order.clientTag ?? "strategy",
    };
    this.orders.push(normalized);
    return id;
  }

  cancelOrder(orderId) {
    const idx = this.orders.findIndex((o) => o.id === orderId && o.status === "PENDING");
    if (idx === -1) return false;
    this.orders[idx].status = "CANCELLED";
    this.orders[idx].updatedAt = Date.now();
    return true;
  }

  _applyFill(fill) {
    const { side, symbol, qty, price, ts } = fill;
    const gross = qty * price;
    const baseFees = this.feePerShare * qty;
    const sellFees = side === "SELL" ? gross * this.secFee + qty * this.tafFee : 0;
    const fees = baseFees + sellFees;

    if (!this.positions[symbol]) {
      this.positions[symbol] = {
        shares: 0,
        avgCost: 0,
        unrealizedPnL: 0,
        realizedPnL: 0,
      };
    }
    const pos = this.positions[symbol];

    if (side === "BUY") {
      const totalCost = pos.avgCost * pos.shares + gross + fees;
      pos.shares += qty;
      pos.avgCost = pos.shares ? totalCost / pos.shares : 0;
      this.cash -= gross + fees;
    } else {
      const qtySell = Math.min(qty, pos.shares);
      const costRemoved = qtySell * pos.avgCost;
      const proceeds = qtySell * price - fees;
      const pnl = proceeds - costRemoved;
      pos.shares -= qtySell;
      pos.realizedPnL += pnl;
      this.cash += proceeds;
      this.dailyPnL += pnl;
      if (!pos.shares) {
        pos.avgCost = 0;
      }
    }

    if (pos.shares === 0 && pos.realizedPnL === 0) {
      delete this.positions[symbol];
    }

    this.fills.push({ ...fill, fees, ts });
    this.dailyTrades += 1;
  }

  _resetDayIfNeeded(ts) {
    const day = new Date(ts).toISOString().slice(0, 10);
    if (this.currentDay !== day) {
      this.currentDay = day;
      this.dailyPnL = 0;
      this.dailyTrades = 0;
    }
  }

  processOrders(bar, referenceVolume = 1_000_000) {
    this._resetDayIfNeeded(bar.ts);
    for (const order of this.orders) {
      if (order.status !== "PENDING") continue;
      let shouldFill = false;
      let fillPrice = bar.close;

      const spreadBps = 2 + Math.random() * 6;
      const impactBps = clamp((order.qty / Math.max(1, referenceVolume)) * 1200, 0, 40);
      const slipBps = this.slippageBps + spreadBps + impactBps;
      const slip = slipBps / 10000;

      if (order.type === "MARKET") {
        shouldFill = true;
      } else if (order.type === "LIMIT") {
        if (order.side === "BUY" && bar.low <= order.limitPrice) shouldFill = true;
        if (order.side === "SELL" && bar.high >= order.limitPrice) shouldFill = true;
        fillPrice = order.limitPrice ?? bar.close;
      } else if (order.type === "STOP") {
        if (order.side === "BUY" && bar.high >= order.stopPrice) shouldFill = true;
        if (order.side === "SELL" && bar.low <= order.stopPrice) shouldFill = true;
      } else if (order.type === "STOP_LIMIT") {
        const trigger =
          (order.side === "BUY" && bar.high >= order.stopPrice) ||
          (order.side === "SELL" && bar.low <= order.stopPrice);
        if (trigger) {
          if (order.side === "BUY" && bar.low <= order.limitPrice) shouldFill = true;
          if (order.side === "SELL" && bar.high >= order.limitPrice) shouldFill = true;
          fillPrice = order.limitPrice ?? bar.close;
        }
      } else if (order.type === "TRAILING_STOP") {
        if (order.trailAnchor == null) {
          order.trailAnchor = bar.close;
        }
        if (order.side === "SELL") {
          order.trailAnchor = Math.max(order.trailAnchor, bar.high);
          const stopPx = order.trailAnchor * (1 - (order.trailingPct ?? 0) / 100);
          if (bar.low <= stopPx) {
            shouldFill = true;
            fillPrice = stopPx;
          }
        } else {
          order.trailAnchor = Math.min(order.trailAnchor, bar.low);
          const stopPx = order.trailAnchor * (1 + (order.trailingPct ?? 0) / 100);
          if (bar.high >= stopPx) {
            shouldFill = true;
            fillPrice = stopPx;
          }
        }
      }

      if (!shouldFill) continue;

      const slipped = order.side === "BUY" ? fillPrice * (1 + slip) : fillPrice * (1 - slip);
      const fill = {
        orderId: order.id,
        symbol: order.symbol,
        side: order.side,
        qty: order.qty,
        price: slipped,
        ts: bar.ts,
        slippageBps: slipBps,
      };
      this._applyFill(fill);
      order.status = "FILLED";
      order.updatedAt = bar.ts;
    }
  }

  getPortfolio(markPrices = {}) {
    let positionsValue = 0;
    const rows = Object.entries(this.positions).map(([symbol, p]) => {
      const px = markPrices[symbol] ?? p.avgCost;
      const val = p.shares * px;
      const upnl = (px - p.avgCost) * p.shares;
      positionsValue += val;
      return {
        symbol,
        shares: p.shares,
        avgCost: p.avgCost,
        mark: px,
        marketValue: val,
        unrealizedPnL: upnl,
        realizedPnL: p.realizedPnL,
      };
    });

    const equity = this.cash + positionsValue;
    return {
      cash: this.cash,
      positions: rows,
      positionsValue,
      equity,
      openOrders: this.orders.filter((o) => o.status === "PENDING"),
      fills: this.fills,
      dailyPnL: this.dailyPnL,
      dailyTrades: this.dailyTrades,
    };
  }

  markEquity(ts, marks) {
    const p = this.getPortfolio(marks);
    this.equityHistory.push({ ts, value: p.equity });
  }

  flattenAll(marks, ts) {
    for (const [symbol, p] of Object.entries(this.positions)) {
      if (p.shares > 0) {
        this.submitOrder({
          symbol,
          side: "SELL",
          qty: p.shares,
          type: "MARKET",
          clientTag: "killswitch",
        });
      }
    }
    const synthBar = {
      ts,
      open: marks,
      high: marks,
      low: marks,
      close: marks,
      volume: 1_000_000,
    };
    const bar = {
      ts,
      open: typeof marks === "number" ? marks : 0,
      high: typeof marks === "number" ? marks : 0,
      low: typeof marks === "number" ? marks : 0,
      close: typeof marks === "number" ? marks : 0,
      volume: 1_000_000,
    };
    if (typeof marks === "number") {
      this.processOrders(bar, 1_000_000);
    } else {
      for (const o of this.orders.filter((x) => x.status === "PENDING")) {
        const px = marks[o.symbol];
        this.processOrders({ ts, open: px, high: px, low: px, close: px, volume: 1_000_000 });
      }
    }
    return synthBar;
  }
}

function runBacktest({ bars, symbol, strategy, params, initialCapital = INITIAL_CAPITAL }) {
  let cash = initialCapital;
  let shares = 0;
  let entryTs = null;
  let entryPrice = 0;
  const equity = [];
  const signals = [];
  const trades = [];

  for (let i = 60; i < bars.length; i += 1) {
    const slice = bars.slice(0, i + 1);
    const bar = bars[i];
    const signal = getSignal(strategy, params, slice);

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

    const value = cash + shares * bar.close;
    equity.push({ ts: bar.ts, value });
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

function useAutoScroll(ref, deps) {
  useEffect(() => {
    if (!ref.current) return;
    ref.current.scrollTop = ref.current.scrollHeight;
  }, deps);
}

function PriceChart({ bars, signals, equity, forecast, replayIndex, strategy, params }) {
  const width = 980;
  const height = 360;
  const margin = { top: 18, right: 18, bottom: 28, left: 48 };

  const plottedBars = replayIndex != null ? bars.slice(0, replayIndex + 1) : bars;
  if (!plottedBars.length) return null;

  const closes = plottedBars.map((b) => b.close);
  const points = plottedBars.map((b) => ({ ts: b.ts, close: b.close }));
  const smaShort = [];
  const smaLong = [];

  for (let i = 0; i < plottedBars.length; i += 1) {
    const c = plottedBars.slice(0, i + 1).map((x) => x.close);
    smaShort.push({ ts: plottedBars[i].ts, value: calcSMA(c, params.smaShort) });
    smaLong.push({ ts: plottedBars[i].ts, value: calcSMA(c, params.smaLong) });
  }

  const x = d3
    .scaleTime()
    .domain(d3.extent(plottedBars, (d) => new Date(d.ts)))
    .range([margin.left, width - margin.right]);

  const allY = closes.concat((forecast || []).flatMap((f) => [f.upper, f.lower]));
  const y = d3
    .scaleLinear()
    .domain([d3.min(allY) * 0.96, d3.max(allY) * 1.04])
    .range([height - margin.bottom, margin.top]);

  const priceLine = d3
    .line()
    .x((d) => x(new Date(d.ts)))
    .y((d) => y(d.close));

  const smaLine = d3
    .line()
    .defined((d) => d.value != null)
    .x((d) => x(new Date(d.ts)))
    .y((d) => y(d.value));

  const fArea = d3
    .area()
    .x((d) => x(new Date(d.ts)))
    .y0((d) => y(d.lower))
    .y1((d) => y(d.upper));

  const signalSubset = (signals || []).filter((s) => s.ts <= plottedBars[plottedBars.length - 1].ts);
  const livePoint = plottedBars[plottedBars.length - 1];

  return (
    <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{ background: "#0b1018", borderRadius: 8 }}>
      <defs>
        <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8f65ff" stopOpacity="0.32" />
          <stop offset="100%" stopColor="#8f65ff" stopOpacity="0.06" />
        </linearGradient>
      </defs>

      <g>
        {y.ticks(6).map((tick) => (
          <line
            key={tick}
            x1={margin.left}
            x2={width - margin.right}
            y1={y(tick)}
            y2={y(tick)}
            stroke="#1e2a3d"
            strokeWidth="1"
          />
        ))}
      </g>

      {forecast?.length ? <path d={fArea(forecast)} fill="url(#cone)" /> : null}
      {forecast?.length ? (
        <path
          d={d3
            .line()
            .x((d) => x(new Date(d.ts)))
            .y((d) => y(d.mid))(forecast)}
          stroke="#9e7cff"
          strokeDasharray="4 4"
          fill="none"
          strokeWidth="2"
        />
      ) : null}

      <path d={priceLine(points)} stroke="#27d29f" fill="none" strokeWidth="2.4" />
      <path d={smaLine(smaShort)} stroke="#50b3ff" fill="none" strokeWidth="1.5" />
      <path d={smaLine(smaLong)} stroke="#ffca56" fill="none" strokeWidth="1.5" />

      {signalSubset.map((s) => (
        <g key={`${s.ts}-${s.side}`}>
          <circle
            cx={x(new Date(s.ts))}
            cy={y(s.price)}
            r="4.5"
            fill={s.side === "BUY" ? "#35e67f" : "#ff6b6b"}
          />
          <text
            x={x(new Date(s.ts)) + 6}
            y={y(s.price) - 8}
            fill={s.side === "BUY" ? "#35e67f" : "#ff8a8a"}
            fontSize="9"
          >
            {s.side}
          </text>
        </g>
      ))}

      <line
        x1={x(new Date(livePoint.ts))}
        x2={x(new Date(livePoint.ts))}
        y1={margin.top}
        y2={height - margin.bottom}
        stroke="#3a4860"
        strokeDasharray="3 4"
      />

      <text x={14} y={16} fill="#a2b4d0" fontSize="10">{strategy}</text>
      <text x={14} y={32} fill="#d4e2ff" fontSize="11">
        Last: {livePoint.close.toFixed(2)}
      </text>

      <line x1={margin.left} x2={margin.left} y1={margin.top} y2={height - margin.bottom} stroke="#2f3d54" />
      <line
        x1={margin.left}
        x2={width - margin.right}
        y1={height - margin.bottom}
        y2={height - margin.bottom}
        stroke="#2f3d54"
      />
    </svg>
  );
}

function EquityChart({ equity }) {
  if (!equity || equity.length < 3) return null;
  const width = 980;
  const height = 170;
  const margin = { top: 12, right: 16, bottom: 22, left: 48 };

  const x = d3
    .scaleTime()
    .domain(d3.extent(equity, (d) => new Date(d.ts)))
    .range([margin.left, width - margin.right]);

  const y = d3
    .scaleLinear()
    .domain([d3.min(equity, (d) => d.value) * 0.98, d3.max(equity, (d) => d.value) * 1.02])
    .range([height - margin.bottom, margin.top]);

  const line = d3
    .line()
    .x((d) => x(new Date(d.ts)))
    .y((d) => y(d.value));

  return (
    <svg width="100%" viewBox={`0 0 ${width} ${height}`} style={{ background: "#0a0f17", borderRadius: 8 }}>
      <path d={line(equity)} stroke="#4da3ff" fill="none" strokeWidth="2" />
      <line x1={margin.left} x2={width - margin.right} y1={height - margin.bottom} y2={height - margin.bottom} stroke="#2f3d54" />
      <line x1={margin.left} x2={margin.left} y1={margin.top} y2={height - margin.bottom} stroke="#2f3d54" />
      <text x={14} y={16} fill="#b8c8e2" fontSize="10">
        Equity Curve
      </text>
    </svg>
  );
}

export default function NexusTradePhase2() {
  const [mode, setMode] = useState("Backtest");
  const [symbol, setSymbol] = useState("AAPL");
  const [strategy, setStrategy] = useState("SMA Crossover");
  const [params, setParams] = useState({ ...DEFAULT_PARAMS });
  const [risk, setRisk] = useState({ ...DEFAULT_RISK });
  const [replaySpeed, setReplaySpeed] = useState(10);
  const [botIntervalMs, setBotIntervalMs] = useState(1000);

  const [botState, setBotState] = useState(BOT_STATES.IDLE);
  const [bars, setBars] = useState(() => generateSyntheticBars({ symbol: "AAPL" }));
  const [replayIndex, setReplayIndex] = useState(120);

  const [backtest, setBacktest] = useState(() =>
    runBacktest({ bars: generateSyntheticBars({ symbol: "AAPL" }), symbol: "AAPL", strategy: "SMA Crossover", params: DEFAULT_PARAMS })
  );

  const exchangeRef = useRef(new SimulatedExchange({ initialCash: INITIAL_CAPITAL }));
  const [portfolio, setPortfolio] = useState(exchangeRef.current.getPortfolio({ AAPL: bars[0]?.close ?? 0 }));
  const [liveSignals, setLiveSignals] = useState([]);
  const [activity, setActivity] = useState([]);
  const [latestPrice, setLatestPrice] = useState(bars[replayIndex]?.close ?? 0);
  const [uptimeSec, setUptimeSec] = useState(0);

  const activityRef = useRef(null);
  useAutoScroll(activityRef, [activity]);

  const logEvent = (msg, level = "INFO") => {
    const stamp = new Date().toLocaleTimeString();
    setActivity((prev) => [...prev.slice(-400), { ts: stamp, msg, level }]);
  };

  useEffect(() => {
    const newBars = generateSyntheticBars({ symbol });
    setBars(newBars);
    setReplayIndex(120);
    setLatestPrice(newBars[120]?.close ?? newBars[0]?.close ?? 0);
    setBacktest(runBacktest({ bars: newBars, symbol, strategy, params }));

    exchangeRef.current = new SimulatedExchange({ initialCash: INITIAL_CAPITAL });
    setPortfolio(exchangeRef.current.getPortfolio({ [symbol]: newBars[120]?.close ?? 0 }));
    setLiveSignals([]);
    setActivity([]);
    setBotState(BOT_STATES.IDLE);
    setUptimeSec(0);
  }, [symbol]);

  const currentBar = bars[replayIndex] ?? bars[bars.length - 1];

  const chartSignals = mode === "Backtest" ? backtest.signals : liveSignals;
  const chartEquity = mode === "Backtest" ? backtest.equity : exchangeRef.current.equityHistory;
  const forecast = mode === "Backtest" ? backtest.forecast : buildMLForecast(bars.slice(0, replayIndex + 1));

  const runBacktestNow = () => {
    const result = runBacktest({ bars, symbol, strategy, params });
    setBacktest(result);
    logEvent(`Backtest completed: return ${formatPct(result.metrics.totalReturn)} | Sharpe ${result.metrics.sharpe.toFixed(2)}`);
  };

  const riskGate = (price) => {
    const p = exchangeRef.current.getPortfolio({ [symbol]: price });
    const allocationCap = p.equity * (risk.maxPositionPct / 100);
    const curExposure = p.positions.find((x) => x.symbol === symbol)?.marketValue ?? 0;

    if (p.dailyPnL < -p.equity * (risk.maxDailyLossPct / 100)) {
      return { ok: false, reason: "Max daily loss exceeded" };
    }
    if (p.dailyTrades >= risk.maxTradesPerDay) {
      return { ok: false, reason: "Max trades per day reached" };
    }

    const maxDd = equityDrawdown(exchangeRef.current.equityHistory);
    if (maxDd > risk.maxDrawdownPct / 100) {
      return { ok: false, reason: "Max drawdown breached" };
    }

    return {
      ok: true,
      maxBuyQty: Math.floor(Math.max(0, allocationCap - curExposure) / price),
    };
  };

  const killSwitch = () => {
    const px = bars[replayIndex]?.close ?? latestPrice;
    const ex = exchangeRef.current;
    const before = ex.getPortfolio({ [symbol]: px });
    for (const row of before.positions) {
      ex.submitOrder({ symbol: row.symbol, side: "SELL", qty: row.shares, type: "MARKET", clientTag: "kill" });
    }
    if (px) ex.processOrders({ ts: Date.now(), open: px, high: px, low: px, close: px, volume: 2_000_000 }, 2_000_000);
    setPortfolio(ex.getPortfolio({ [symbol]: px }));
    setBotState(BOT_STATES.STOPPED);
    logEvent("KILL SWITCH ACTIVATED: flattened positions and stopped bot", "WARN");
  };

  const manualClosePosition = (sym, qty) => {
    const px = bars[replayIndex]?.close ?? latestPrice;
    exchangeRef.current.submitOrder({ symbol: sym, side: "SELL", qty, type: "MARKET", clientTag: "manual" });
    exchangeRef.current.processOrders({ ts: Date.now(), open: px, high: px, low: px, close: px, volume: 1_500_000 }, 1_500_000);
    setPortfolio(exchangeRef.current.getPortfolio({ [sym]: px }));
    logEvent(`Manual override: closed ${qty} ${sym}`);
  };

  useEffect(() => {
    if (botState !== BOT_STATES.RUNNING || mode === "Backtest") return;

    const tickMs = Math.max(80, Math.floor(botIntervalMs / replaySpeed));
    const id = setInterval(() => {
      setReplayIndex((idx) => {
        const next = Math.min(idx + 1, bars.length - 1);
        const bar = bars[next];
        if (!bar) return idx;

        const windowBars = bars.slice(0, next + 1);
        const signal = getSignal(strategy, params, windowBars);

        logEvent(
          `Checking ${symbol} @ ${bar.close.toFixed(2)} | Signal=${signal.action} (${signal.reason})`
        );

        const ex = exchangeRef.current;

        const marks = { [symbol]: bar.close };
        ex.markEquity(bar.ts, marks);

        for (const row of ex.getPortfolio(marks).positions) {
          const stopPx = row.avgCost * (1 - risk.stopLossPct / 100);
          const tpPx = row.avgCost * (1 + risk.takeProfitPct / 100);
          if (bar.low <= stopPx) {
            ex.submitOrder({ symbol: row.symbol, side: "SELL", qty: row.shares, type: "MARKET", clientTag: "stoploss" });
            logEvent(`Stop loss triggered ${row.symbol} @ ${stopPx.toFixed(2)}`, "WARN");
          } else if (bar.high >= tpPx) {
            ex.submitOrder({ symbol: row.symbol, side: "SELL", qty: row.shares, type: "LIMIT", limitPrice: tpPx, clientTag: "takeprofit" });
            logEvent(`Take profit target placed ${row.symbol} @ ${tpPx.toFixed(2)}`);
          }
        }

        if (signal.action !== "HOLD") {
          const gate = riskGate(bar.close);
          if (!gate.ok) {
            logEvent(`Risk filter rejected trade: ${gate.reason}`, "WARN");
            if (gate.reason.includes("loss") || gate.reason.includes("drawdown")) {
              setBotState(BOT_STATES.STOPPED);
              killSwitch();
            }
          } else if (signal.action === "BUY") {
            const qty = Math.max(0, gate.maxBuyQty);
            if (qty > 0) {
              const orderId = ex.submitOrder({ symbol, side: "BUY", qty, type: "MARKET", clientTag: "signal" });
              setLiveSignals((prev) => [...prev.slice(-500), { ts: bar.ts, side: "BUY", price: bar.close }]);
              logEvent(`ORDER SUBMITTED ${orderId}: BUY ${qty} ${symbol} @ MARKET`);
              ex.submitOrder({
                symbol,
                side: "SELL",
                qty,
                type: "TRAILING_STOP",
                trailingPct: risk.trailingStopPct,
                clientTag: "trail",
              });
            }
          } else {
            const pos = ex.getPortfolio(marks).positions.find((p) => p.symbol === symbol);
            if (pos && pos.shares > 0) {
              const orderId = ex.submitOrder({ symbol, side: "SELL", qty: pos.shares, type: "MARKET", clientTag: "signal" });
              setLiveSignals((prev) => [...prev.slice(-500), { ts: bar.ts, side: "SELL", price: bar.close }]);
              logEvent(`ORDER SUBMITTED ${orderId}: SELL ${pos.shares} ${symbol} @ MARKET`);
            }
          }
        }

        const preFillCount = ex.fills.length;
        ex.processOrders(bar, bar.volume);
        const postFills = ex.fills.slice(preFillCount);
        postFills.forEach((fill) => {
          logEvent(
            `FILLED ${fill.side} ${fill.qty} ${fill.symbol} @ ${fill.price.toFixed(2)} (slippage ${fill.slippageBps.toFixed(1)} bps)`
          );
        });

        const snap = ex.getPortfolio(marks);
        setPortfolio(snap);
        setLatestPrice(bar.close);
        setUptimeSec((x) => x + Math.floor(tickMs / 1000));

        if (next >= bars.length - 1) {
          logEvent("Replay completed; bot paused.", "WARN");
          setBotState(BOT_STATES.PAUSED);
        }

        return next;
      });
    }, tickMs);

    return () => clearInterval(id);
  }, [botState, mode, botIntervalMs, replaySpeed, bars, strategy, params, risk, symbol]);

  const statusColor =
    botState === BOT_STATES.RUNNING
      ? "#37d67a"
      : botState === BOT_STATES.PAUSED
        ? "#ffcc55"
        : botState === BOT_STATES.STOPPED
          ? "#ff6868"
          : "#90a3c0";

  const todayPnl = portfolio.dailyPnL;
  const totalUnrealized = portfolio.positions.reduce((a, b) => a + b.unrealizedPnL, 0);
  const metrics = backtest.metrics;

  return (
    <div
      style={{
        minHeight: "100vh",
        background:
          "radial-gradient(1300px 520px at 50% -10%, #183053 0%, #0a0f17 55%, #060910 100%)",
        color: "#d7e3fa",
        fontFamily: "'IBM Plex Sans', 'Manrope', sans-serif",
        padding: 14,
      }}
    >
      <style>{`
        .card { background: rgba(10,16,26,0.92); border: 1px solid #1f3148; border-radius: 10px; }
        .title { font-size: 12px; letter-spacing: 0.08em; color: #9eb4d6; text-transform: uppercase; }
        .row { display: flex; gap: 8px; align-items: center; }
        .btn { border: 1px solid #355172; background: #102034; color: #d2e2ff; padding: 7px 10px; border-radius: 6px; cursor: pointer; font-weight: 600; }
        .btn:hover { filter: brightness(1.1); }
        .btn-danger { background: #381a1a; border-color: #8a3c3c; color: #ffb6b6; }
        .input, .select { width: 100%; background: #0c1623; color: #d6e4fd; border: 1px solid #2e4461; border-radius: 6px; padding: 6px 8px; }
        .feed-item { font-size: 12px; padding: 4px 0; border-bottom: 1px dashed #1d2d44; }
        .metric { background: #0b1421; border: 1px solid #203652; border-radius: 8px; padding: 7px; }
      `}</style>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={{ fontSize: 21, fontWeight: 800, letterSpacing: "0.08em" }}>NEXUS TRADE</div>
        <div className="row" style={{ gap: 16 }}>
          <div>Bot: <span style={{ color: statusColor, fontWeight: 700 }}>{botState}</span></div>
          <div>Mode: <strong>{mode}</strong></div>
          <div>Equity: <strong>{formatMoney(portfolio.equity)}</strong></div>
        </div>
      </div>

      <div style={{ marginBottom: 8, color: "#f8cba9", fontSize: 12 }}>
        This is a simulation tool for educational purposes. Past performance does not guarantee future results. Trading involves risk of loss.
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "290px minmax(0,1fr) 320px", gap: 10 }}>
        <div className="card" style={{ padding: 10, height: "calc(100vh - 140px)", overflow: "auto" }}>
          <div className="title">Control Panel</div>

          <div style={{ marginTop: 10 }}>
            <div style={{ fontSize: 12, marginBottom: 4 }}>Mode</div>
            <select className="select" value={mode} onChange={(e) => setMode(e.target.value)}>
              {MODE_OPTIONS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
          </div>

          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 12, marginBottom: 4 }}>Symbol</div>
            <select className="select" value={symbol} onChange={(e) => setSymbol(e.target.value)}>
              {SYMBOLS.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>

          <div style={{ marginTop: 8 }}>
            <div style={{ fontSize: 12, marginBottom: 4 }}>Strategy</div>
            <select className="select" value={strategy} onChange={(e) => setStrategy(e.target.value)}>
              {STRATEGIES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="title">Strategy Params</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6 }}>
              <input className="input" type="number" value={params.smaShort} onChange={(e) => setParams((p) => ({ ...p, smaShort: +e.target.value }))} />
              <input className="input" type="number" value={params.smaLong} onChange={(e) => setParams((p) => ({ ...p, smaLong: +e.target.value }))} />
              <input className="input" type="number" value={params.rsiOversold} onChange={(e) => setParams((p) => ({ ...p, rsiOversold: +e.target.value }))} />
              <input className="input" type="number" value={params.rsiOverbought} onChange={(e) => setParams((p) => ({ ...p, rsiOverbought: +e.target.value }))} />
              <input className="input" type="number" value={params.bbPeriod} onChange={(e) => setParams((p) => ({ ...p, bbPeriod: +e.target.value }))} />
              <input className="input" type="number" step="0.1" value={params.bbStd} onChange={(e) => setParams((p) => ({ ...p, bbStd: +e.target.value }))} />
            </div>
            <button className="btn" style={{ width: "100%", marginTop: 8 }} onClick={runBacktestNow}>
              Run Backtest
            </button>
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="title">Risk Controls</div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6 }}>
              <input className="input" type="number" value={risk.maxPositionPct} onChange={(e) => setRisk((r) => ({ ...r, maxPositionPct: +e.target.value }))} title="max position %" />
              <input className="input" type="number" value={risk.maxDailyLossPct} onChange={(e) => setRisk((r) => ({ ...r, maxDailyLossPct: +e.target.value }))} title="max daily loss %" />
              <input className="input" type="number" value={risk.maxDrawdownPct} onChange={(e) => setRisk((r) => ({ ...r, maxDrawdownPct: +e.target.value }))} title="max drawdown %" />
              <input className="input" type="number" value={risk.maxTradesPerDay} onChange={(e) => setRisk((r) => ({ ...r, maxTradesPerDay: +e.target.value }))} title="max trades" />
              <input className="input" type="number" value={risk.stopLossPct} onChange={(e) => setRisk((r) => ({ ...r, stopLossPct: +e.target.value }))} title="stop loss %" />
              <input className="input" type="number" value={risk.trailingStopPct} onChange={(e) => setRisk((r) => ({ ...r, trailingStopPct: +e.target.value }))} title="trailing stop %" />
            </div>
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="title">Replay</div>
            <div className="row" style={{ marginTop: 6 }}>
              <select className="select" value={replaySpeed} onChange={(e) => setReplaySpeed(+e.target.value)}>
                {REPLAY_SPEEDS.map((s) => (
                  <option key={s} value={s}>{s}x</option>
                ))}
              </select>
              <input
                className="input"
                type="number"
                min="100"
                step="100"
                value={botIntervalMs}
                onChange={(e) => setBotIntervalMs(+e.target.value)}
                title="bot interval"
              />
            </div>
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="title">Portfolio</div>
            <div style={{ fontSize: 12, marginTop: 6 }}>Cash: {formatMoney(portfolio.cash)}</div>
            <div style={{ fontSize: 12 }}>Positions: {formatMoney(portfolio.positionsValue)}</div>
            <div style={{ fontSize: 12, color: totalUnrealized >= 0 ? "#59df8b" : "#ff8787" }}>
              Unrealized: {formatMoney(totalUnrealized)}
            </div>
            <div style={{ fontSize: 12, color: todayPnl >= 0 ? "#59df8b" : "#ff8787" }}>
              Today P&L: {formatMoney(todayPnl)}
            </div>
            <div style={{ fontSize: 12 }}>Trades Today: {portfolio.dailyTrades}</div>
          </div>

          <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
            <button className="btn" onClick={() => setBotState(BOT_STATES.RUNNING)}>Start</button>
            <button className="btn" onClick={() => setBotState(BOT_STATES.PAUSED)}>Pause</button>
            <button className="btn" onClick={() => setBotState(BOT_STATES.STOPPED)}>Stop</button>
            <button className="btn btn-danger" onClick={killSwitch}>Kill</button>
          </div>

          <div style={{ marginTop: 8, fontSize: 12, color: "#97aace" }}>
            Uptime: {uptimeSec}s | Last: {latestPrice.toFixed(2)}
          </div>
        </div>

        <div className="card" style={{ padding: 10, minHeight: "calc(100vh - 140px)", overflow: "auto" }}>
          <PriceChart
            bars={bars}
            signals={chartSignals}
            equity={chartEquity}
            forecast={forecast}
            replayIndex={mode === "Backtest" ? null : replayIndex}
            strategy={strategy}
            params={params}
          />

          <div style={{ marginTop: 8 }}>
            <EquityChart equity={chartEquity} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 8, marginTop: 8 }}>
            <div className="metric"><div className="title">Total Return</div><div>{formatPct(metrics.totalReturn || 0)}</div></div>
            <div className="metric"><div className="title">Sharpe</div><div>{(metrics.sharpe || 0).toFixed(2)}</div></div>
            <div className="metric"><div className="title">Sortino</div><div>{(metrics.sortino || 0).toFixed(2)}</div></div>
            <div className="metric"><div className="title">Max DD</div><div>{formatPct(metrics.maxDrawdown || 0)}</div></div>
            <div className="metric"><div className="title">Win Rate</div><div>{formatPct(metrics.winRate || 0)}</div></div>
            <div className="metric"><div className="title">Profit Factor</div><div>{(metrics.profitFactor || 0).toFixed(2)}</div></div>
            <div className="metric"><div className="title">Expectancy</div><div>{formatMoney(metrics.expectancy || 0)}</div></div>
            <div className="metric"><div className="title">Avg Duration</div><div>{(metrics.avgTradeDurationDays || 0).toFixed(1)}d</div></div>
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="title">Open Positions</div>
            <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse", marginTop: 5 }}>
              <thead>
                <tr style={{ color: "#98afd4", textAlign: "left" }}>
                  <th>Symbol</th><th>Qty</th><th>Avg</th><th>Mark</th><th>U-P&L</th><th>Action</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.positions.map((p) => (
                  <tr key={p.symbol} style={{ borderTop: "1px solid #1f3148" }}>
                    <td>{p.symbol}</td>
                    <td>{p.shares}</td>
                    <td>{p.avgCost.toFixed(2)}</td>
                    <td>{p.mark.toFixed(2)}</td>
                    <td style={{ color: p.unrealizedPnL >= 0 ? "#56d987" : "#ff8383" }}>{formatMoney(p.unrealizedPnL)}</td>
                    <td>
                      <button className="btn" style={{ padding: "3px 7px" }} onClick={() => manualClosePosition(p.symbol, p.shares)}>
                        Close
                      </button>
                    </td>
                  </tr>
                ))}
                {!portfolio.positions.length && (
                  <tr><td colSpan="6" style={{ color: "#6f88ad", paddingTop: 6 }}>No open positions</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="title">Pending Orders</div>
            <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse", marginTop: 5 }}>
              <thead>
                <tr style={{ color: "#98afd4", textAlign: "left" }}>
                  <th>ID</th><th>Side</th><th>Type</th><th>Qty</th><th>Limit/Stop</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.openOrders.map((o) => (
                  <tr key={o.id} style={{ borderTop: "1px solid #1f3148" }}>
                    <td>{o.id}</td><td>{o.side}</td><td>{o.type}</td><td>{o.qty}</td>
                    <td>{o.limitPrice?.toFixed(2) || o.stopPrice?.toFixed(2) || "-"}</td>
                  </tr>
                ))}
                {!portfolio.openOrders.length && (
                  <tr><td colSpan="5" style={{ color: "#6f88ad", paddingTop: 6 }}>No pending orders</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ padding: 10, height: "calc(100vh - 140px)", display: "flex", flexDirection: "column" }}>
          <div className="title">Activity Feed</div>
          <div ref={activityRef} style={{ marginTop: 6, overflow: "auto", flex: 1, background: "#08121f", border: "1px solid #1f3047", borderRadius: 8, padding: 8 }}>
            {activity.map((a, i) => (
              <div key={`${a.ts}-${i}`} className="feed-item" style={{ color: a.level === "WARN" ? "#ff9a9a" : "#c9dcff" }}>
                [{a.ts}] {a.msg}
              </div>
            ))}
            {!activity.length && <div style={{ color: "#6f88ad", fontSize: 12 }}>Bot feed will stream here in real time.</div>}
          </div>

          <div style={{ marginTop: 8, fontSize: 12, color: "#9ab0d5" }}>
            <div>State: {botState}</div>
            <div>Monitoring: {symbol}</div>
            <div>Replay speed: {replaySpeed}x</div>
            <div>Next check: {(Math.max(80, Math.floor(botIntervalMs / replaySpeed)) / 1000).toFixed(2)}s</div>
            <div style={{ marginTop: 6, color: "#ffb8b8" }}>
              Live mode is opt-in only; keep paper mode as default unless explicit broker credentials are provided.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
