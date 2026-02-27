import { isValidPrice } from "./utils";

function toNumber(value, fallback = 0) {
  if (value == null || value === "") return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function buildAuthHeaders(apiKey, apiSecret) {
  return {
    "APCA-API-KEY-ID": apiKey,
    "APCA-API-SECRET-KEY": apiSecret,
    "Content-Type": "application/json",
  };
}

export class AlpacaPaperExecutionAdapter {
  constructor({ apiKey, apiSecret, baseUrl = "https://paper-api.alpaca.markets" }) {
    this.apiKey = apiKey;
    this.apiSecret = apiSecret;
    this.baseUrl = baseUrl;
    this.equityHistory = [];
    this.knownFillIds = new Set();
    this.lastFillSyncTs = null;
    this.dailyPnL = 0;
    this.dailyTrades = 0;
    // Short-lived portfolio snapshot cache — prevents multiple getPortfolio() calls
    // within the same bot tick cycle from each making 3 round-trips to Alpaca.
    this._portfolioCache = null; // { data, expiresAt }
    this._PORTFOLIO_CACHE_TTL_MS = 8_000;
  }

  setCredentials({ apiKey, apiSecret }) {
    this.apiKey = apiKey;
    this.apiSecret = apiSecret;
  }

  _validateCreds() {
    if (!this.apiKey) throw new Error("Alpaca API key is required");
    if (!this.apiSecret) throw new Error("Alpaca API secret is required");
  }

  async _request(path, init = {}) {
    this._validateCreds();
    const response = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        ...buildAuthHeaders(this.apiKey, this.apiSecret),
        ...(init.headers || {}),
      },
    });

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new Error(`Alpaca ${response.status}: ${body || response.statusText}`);
    }

    if (response.status === 204) return null;
    return response.json();
  }

  async submitOrder(order) {
    const payload = {
      symbol: order.symbol,
      qty: String(Math.max(1, Math.floor(order.qty))),
      side: order.side.toLowerCase(),
      type: (order.type || "MARKET").toLowerCase(),
      time_in_force: "day",
    };

    if (payload.type === "limit" && isValidPrice(order.limitPrice)) {
      payload.limit_price = String(order.limitPrice);
    }
    if (payload.type === "stop" && isValidPrice(order.stopPrice)) {
      payload.stop_price = String(order.stopPrice);
    }
    if (payload.type === "stop_limit") {
      if (isValidPrice(order.stopPrice)) payload.stop_price = String(order.stopPrice);
      if (isValidPrice(order.limitPrice)) payload.limit_price = String(order.limitPrice);
    }

    const data = await this._request("/v2/orders", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    // Portfolio positions/cash change after an order — stale cache must be cleared
    this._invalidatePortfolioCache();
    return data?.id || `alpaca-${Date.now()}`;
  }

  async cancelOrder(orderId) {
    await this._request(`/v2/orders/${orderId}`, { method: "DELETE" });
    return true;
  }

  async listOpenOrders() {
    const data = await this._request("/v2/orders?status=open&direction=desc&limit=100", {
      method: "GET",
    });
    return Array.isArray(data) ? data : [];
  }

  _invalidatePortfolioCache() {
    this._portfolioCache = null;
  }

  async getPortfolio() {
    const now = Date.now();
    if (this._portfolioCache && now < this._portfolioCache.expiresAt) {
      return this._portfolioCache.data;
    }

    const [account, positions, openOrders] = await Promise.all([
      this._request("/v2/account", { method: "GET" }),
      this._request("/v2/positions", { method: "GET" }),
      this.listOpenOrders(),
    ]);

    const rows = (Array.isArray(positions) ? positions : []).map((p) => ({
      symbol: p.symbol,
      shares: toNumber(p.qty),
      avgCost: toNumber(p.avg_entry_price),
      mark: toNumber(p.current_price),
      marketValue: toNumber(p.market_value),
      unrealizedPnL: toNumber(p.unrealized_pl),
    }));

    const cash = toNumber(account.cash);
    const equity = toNumber(account.equity);
    const positionsValue = rows.reduce((sum, row) => sum + row.marketValue, 0);

    const snapshot = {
      cash,
      equity,
      positions: rows,
      positionsValue,
      openOrders: openOrders.map((o) => ({
        id: o.id,
        side: o.side?.toUpperCase(),
        type: o.type?.toUpperCase(),
        symbol: o.symbol,
        qty: toNumber(o.qty),
        limitPrice: toNumber(o.limit_price, null),
        stopPrice: toNumber(o.stop_price, null),
        status: o.status,
      })),
      fills: [],
      dailyPnL: toNumber(account.equity) - toNumber(account.last_equity),
      dailyTrades: this.dailyTrades,
    };

    this._portfolioCache = { data: snapshot, expiresAt: Date.now() + this._PORTFOLIO_CACHE_TTL_MS };
    return snapshot;
  }

  markEquity(ts, portfolioSnapshot) {
    const value = toNumber(portfolioSnapshot?.equity);
    if (!Number.isFinite(value) || value <= 0) return;
    this.equityHistory.push({ ts, value });
  }

  async reconcileFills() {
    const updatedAfter = this.lastFillSyncTs
      ? `&after=${encodeURIComponent(new Date(this.lastFillSyncTs).toISOString())}`
      : "";

    const data = await this._request(
      `/v2/orders?status=closed&direction=desc&limit=100&nested=false${updatedAfter}`,
      { method: "GET" }
    );

    const orders = Array.isArray(data) ? data : [];
    const fills = [];

    orders.forEach((order) => {
      const id = order.id;
      if (this.knownFillIds.has(id)) return;
      const filledQty = toNumber(order.filled_qty);
      const fillPrice = toNumber(order.filled_avg_price);
      if (filledQty <= 0 || !isValidPrice(fillPrice)) return;

      this.knownFillIds.add(id);
      fills.push({
        orderId: id,
        symbol: order.symbol,
        side: order.side?.toUpperCase(),
        qty: filledQty,
        price: fillPrice,
        ts: new Date(order.filled_at || order.updated_at || order.created_at || Date.now()).getTime(),
        slippageBps: 0,
        fees: 0,
      });
    });

    this.dailyTrades += fills.length;
    this.lastFillSyncTs = Date.now();
    // New fills mean positions have changed — portfolio cache is stale
    if (fills.length > 0) {
      this._invalidatePortfolioCache();
    }
    return fills;
  }

  async closeAllPositions() {
    this._validateCreds();
    await this._request("/v2/positions", { method: "DELETE" });
    this._invalidatePortfolioCache();
  }

  serializeState() {
    return {
      equityHistory: this.equityHistory,
      knownFillIds: Array.from(this.knownFillIds),
      lastFillSyncTs: this.lastFillSyncTs,
      dailyPnL: this.dailyPnL,
      dailyTrades: this.dailyTrades,
    };
  }

  restoreState(state = {}) {
    this.equityHistory = Array.isArray(state.equityHistory) ? state.equityHistory : [];
    this.knownFillIds = new Set(Array.isArray(state.knownFillIds) ? state.knownFillIds : []);
    this.lastFillSyncTs = Number.isFinite(state.lastFillSyncTs) ? state.lastFillSyncTs : null;
    this.dailyPnL = toNumber(state.dailyPnL, 0);
    this.dailyTrades = toNumber(state.dailyTrades, 0);
  }
}
