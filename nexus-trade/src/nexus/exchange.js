import { INITIAL_CAPITAL } from "./constants";
import { clamp, isValidPrice } from "./utils";

export class SimulatedExchange {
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
    const submittedTs = Number.isFinite(order.submittedTs) ? order.submittedTs : Date.now();
    const normalized = {
      id,
      status: "PENDING",
      createdAt: submittedTs,
      updatedAt: submittedTs,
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
      this.cash += proceeds;
      this.dailyPnL += pnl;
      if (pos.shares <= 0) {
        delete this.positions[symbol];
      }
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
    if (!bar || !isValidPrice(bar.close)) return [];
    this._resetDayIfNeeded(bar.ts);
    const fills = [];

    for (const order of this.orders) {
      if (order.status !== "PENDING") continue;
      if (bar.symbol && order.symbol !== bar.symbol) continue;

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
          const stopPx = order.trailAnchor * (1 - (order.trailingPct ?? 1) / 100);
          if (bar.low <= stopPx) {
            shouldFill = true;
            fillPrice = stopPx;
          }
        } else {
          order.trailAnchor = Math.min(order.trailAnchor, bar.low);
          const stopPx = order.trailAnchor * (1 + (order.trailingPct ?? 1) / 100);
          if (bar.high >= stopPx) {
            shouldFill = true;
            fillPrice = stopPx;
          }
        }
      }

      if (!shouldFill) continue;
      if (!isValidPrice(fillPrice)) fillPrice = bar.close;
      if (!isValidPrice(fillPrice)) continue;

      const slipped = order.side === "BUY" ? fillPrice * (1 + slip) : fillPrice * (1 - slip);
      if (!isValidPrice(slipped)) continue;
      const currentShares = this.positions[order.symbol]?.shares ?? 0;
      const fillQty = order.side === "SELL" ? Math.min(order.qty, Math.max(0, currentShares)) : order.qty;
      if (fillQty <= 0) {
        order.status = "CANCELLED";
        order.updatedAt = bar.ts;
        continue;
      }

      const fill = {
        orderId: order.id,
        symbol: order.symbol,
        side: order.side,
        qty: fillQty,
        price: slipped,
        ts: bar.ts,
        slippageBps: slipBps,
        fillDelayMs: Math.max(0, bar.ts - (order.createdAt ?? bar.ts)),
      };
      this._applyFill(fill);
      order.status = "FILLED";
      order.updatedAt = bar.ts;
      fills.push(fill);
    }

    return fills;
  }

  getPortfolio(markPrices = {}) {
    let positionsValue = 0;
    const rows = Object.entries(this.positions)
      .filter(([, p]) => p.shares > 0)
      .map(([symbol, p]) => {
        const mark = isValidPrice(markPrices[symbol]) ? markPrices[symbol] : p.avgCost;
        const marketValue = p.shares * mark;
        const unrealizedPnL = (mark - p.avgCost) * p.shares;
        positionsValue += marketValue;
        return {
          symbol,
          shares: p.shares,
          avgCost: p.avgCost,
          mark,
          marketValue,
          unrealizedPnL,
        };
      });

    return {
      cash: this.cash,
      positions: rows,
      positionsValue,
      equity: this.cash + positionsValue,
      openOrders: this.orders.filter((o) => o.status === "PENDING"),
      fills: this.fills,
      dailyPnL: this.dailyPnL,
      dailyTrades: this.dailyTrades,
    };
  }

  markEquity(ts, marks) {
    const snap = this.getPortfolio(marks);
    this.equityHistory.push({ ts, value: snap.equity });
  }

  serializeState() {
    return {
      cash: this.cash,
      positions: this.positions,
      orders: this.orders,
      fills: this.fills,
      equityHistory: this.equityHistory,
      orderSeq: this.orderSeq,
      slippageBps: this.slippageBps,
      feePerShare: this.feePerShare,
      secFee: this.secFee,
      tafFee: this.tafFee,
      dailyPnL: this.dailyPnL,
      dailyTrades: this.dailyTrades,
      currentDay: this.currentDay,
    };
  }

  restoreState(state = {}) {
    this.cash = Number.isFinite(state.cash) ? state.cash : this.cash;
    this.positions = state.positions && typeof state.positions === "object" ? state.positions : {};
    this.orders = Array.isArray(state.orders) ? state.orders : [];
    this.fills = Array.isArray(state.fills) ? state.fills : [];
    this.equityHistory = Array.isArray(state.equityHistory) ? state.equityHistory : [];
    this.orderSeq = Number.isFinite(state.orderSeq) ? state.orderSeq : 1;
    this.slippageBps = Number.isFinite(state.slippageBps) ? state.slippageBps : this.slippageBps;
    this.feePerShare = Number.isFinite(state.feePerShare) ? state.feePerShare : this.feePerShare;
    this.secFee = Number.isFinite(state.secFee) ? state.secFee : this.secFee;
    this.tafFee = Number.isFinite(state.tafFee) ? state.tafFee : this.tafFee;
    this.dailyPnL = Number.isFinite(state.dailyPnL) ? state.dailyPnL : 0;
    this.dailyTrades = Number.isFinite(state.dailyTrades) ? state.dailyTrades : 0;
    this.currentDay = typeof state.currentDay === "string" ? state.currentDay : null;
  }
}
