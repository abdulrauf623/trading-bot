import { isValidPrice } from "./utils";

// Module-level cache for REST quote polling. Keyed by "<providerId>:<symbol>".
// Prevents hammering provider APIs when the WebSocket falls back to REST or when
// multiple bot symbols request quotes within the same polling interval.
const _quoteCache = new Map(); // key → { value, expiresAt }
const QUOTE_CACHE_TTL_MS = 5_000; // 5 s — fast enough for paper trading, safe for rate limits

function _getCachedQuote(key) {
  const entry = _quoteCache.get(key);
  if (entry && Date.now() < entry.expiresAt) return entry.value;
  return null;
}

function _setCachedQuote(key, value) {
  _quoteCache.set(key, { value, expiresAt: Date.now() + QUOTE_CACHE_TTL_MS });
}

export const LIVE_API_PROVIDERS = [
  {
    id: "finnhub",
    label: "Finnhub",
    capabilities: ["REST", "WebSocket"],
    requiresSecret: false,
    docs: "https://finnhub.io/docs/api",
  },
  {
    id: "alpaca",
    label: "Alpaca",
    capabilities: ["REST", "WebSocket", "Broker"],
    requiresSecret: true,
    docs: "https://docs.alpaca.markets/docs",
  },
  {
    id: "alphavantage",
    label: "Alpha Vantage",
    capabilities: ["REST"],
    requiresSecret: false,
    docs: "https://www.alphavantage.co/documentation/",
  },
  {
    id: "twelvedata",
    label: "Twelve Data",
    capabilities: ["REST", "WebSocket"],
    requiresSecret: false,
    docs: "https://twelvedata.com/docs",
  },
  {
    id: "marketstack",
    label: "Marketstack",
    capabilities: ["REST"],
    requiresSecret: false,
    docs: "https://marketstack.com/documentation",
  },
];

function asNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function parseTimestamp(value) {
  if (!value) return Date.now();
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : Date.now();
}

function ensureApiKey(apiKey, providerLabel) {
  if (!apiKey) {
    throw new Error(`${providerLabel} API key is required`);
  }
}

function ensureApiSecret(apiSecret, providerLabel) {
  if (!apiSecret) {
    throw new Error(`${providerLabel} API secret is required`);
  }
}

async function fetchJson(url, init = {}) {
  const response = await fetch(url, init);
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new Error(`HTTP ${response.status}: ${body || response.statusText}`);
  }
  return response.json();
}

async function fetchFinnhubQuote({ symbol, apiKey }) {
  ensureApiKey(apiKey, "Finnhub");
  const url = `https://finnhub.io/api/v1/quote?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(apiKey)}`;
  const data = await fetchJson(url);
  const price = asNumber(data.c);
  if (!isValidPrice(price)) {
    throw new Error("Finnhub returned invalid quote");
  }
  return {
    price,
    ts: (asNumber(data.t) || 0) * 1000 || Date.now(),
    volume: null,
    source: "Finnhub",
    raw: data,
  };
}

async function fetchAlpacaQuote({ symbol }) {
  // Route through the backend proxy so credentials stay server-side and the
  // 5-minute DB cache is shared across all callers (avoids per-browser polling).
  const url = `/api/proxy/quote?symbol=${encodeURIComponent(symbol)}`;
  const data = await fetchJson(url);

  const price = asNumber(data?.data?.price ?? data?.price);
  if (!isValidPrice(price)) {
    throw new Error("Alpaca proxy returned invalid quote");
  }

  return {
    price,
    ts: parseTimestamp(data?.data?.asOf ?? data?.asOf),
    volume: null,
    source: "Alpaca",
    raw: data,
  };
}

async function fetchAlphaVantageQuote({ symbol, apiKey }) {
  ensureApiKey(apiKey, "Alpha Vantage");

  const url = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(apiKey)}`;
  const data = await fetchJson(url);

  const quote = data["Global Quote"] || {};
  const price = asNumber(quote["05. price"]);
  if (!isValidPrice(price)) {
    throw new Error(data.Note || data.Information || "Alpha Vantage returned invalid quote");
  }

  return {
    price,
    ts: parseTimestamp(quote["07. latest trading day"]),
    volume: asNumber(quote["06. volume"]),
    source: "Alpha Vantage",
    raw: data,
  };
}

async function fetchTwelveDataQuote({ symbol, apiKey }) {
  ensureApiKey(apiKey, "Twelve Data");

  const url = `https://api.twelvedata.com/price?symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(apiKey)}`;
  const data = await fetchJson(url);

  const price = asNumber(data.price);
  if (!isValidPrice(price)) {
    throw new Error(data.message || "Twelve Data returned invalid quote");
  }

  return {
    price,
    ts: Date.now(),
    volume: null,
    source: "Twelve Data",
    raw: data,
  };
}

async function fetchMarketstackQuote({ symbol, apiKey }) {
  ensureApiKey(apiKey, "Marketstack");

  const url = `https://api.marketstack.com/v1/intraday/latest?access_key=${encodeURIComponent(apiKey)}&symbols=${encodeURIComponent(symbol)}`;
  const data = await fetchJson(url);

  const row = data?.data?.[0] ?? null;
  const price = asNumber(row?.last ?? row?.close ?? row?.open);
  if (!isValidPrice(price)) {
    throw new Error(data?.error?.message || "Marketstack returned invalid quote");
  }

  return {
    price,
    ts: parseTimestamp(row?.date),
    volume: asNumber(row?.volume),
    source: "Marketstack",
    raw: data,
  };
}

export async function fetchLiveQuote({ providerId, symbol, apiKey, apiSecret }) {
  const cacheKey = `${providerId}:${symbol}`;
  const cached = _getCachedQuote(cacheKey);
  if (cached) return cached;

  let result;
  switch (providerId) {
    case "finnhub":
      result = await fetchFinnhubQuote({ symbol, apiKey });
      break;
    case "alpaca":
      result = await fetchAlpacaQuote({ symbol, apiKey, apiSecret });
      break;
    case "alphavantage":
      result = await fetchAlphaVantageQuote({ symbol, apiKey });
      break;
    case "twelvedata":
      result = await fetchTwelveDataQuote({ symbol, apiKey });
      break;
    case "marketstack":
      result = await fetchMarketstackQuote({ symbol, apiKey });
      break;
    default:
      throw new Error(`Unsupported live provider: ${providerId}`);
  }

  _setCachedQuote(cacheKey, result);
  return result;
}

function emitQuote(onQuote, payload) {
  if (!isValidPrice(payload.price)) return;
  onQuote?.({
    symbol: payload.symbol || null,
    price: payload.price,
    ts: payload.ts || Date.now(),
    volume: payload.volume || null,
    source: payload.source,
    transport: "WebSocket",
    raw: payload.raw || null,
  });
}

function normalizeSymbols(symbol, symbols) {
  if (Array.isArray(symbols) && symbols.length) {
    return Array.from(new Set(symbols.map((x) => String(x).trim().toUpperCase()).filter(Boolean)));
  }
  if (symbol) return [String(symbol).trim().toUpperCase()];
  return [];
}

function connectFinnhubStream({ symbol, symbols, apiKey, onQuote, onStatus, onError }) {
  ensureApiKey(apiKey, "Finnhub");
  const streamSymbols = normalizeSymbols(symbol, symbols);
  if (!streamSymbols.length) throw new Error("At least one symbol is required for Finnhub stream");
  const ws = new WebSocket(`wss://ws.finnhub.io?token=${encodeURIComponent(apiKey)}`);

  ws.onopen = () => {
    streamSymbols.forEach((sym) => ws.send(JSON.stringify({ type: "subscribe", symbol: sym })));
    onStatus?.({ connected: true, transport: "WebSocket" });
  };

  ws.onmessage = (event) => {
    try {
      const message = JSON.parse(event.data);
      if (message.type !== "trade" || !Array.isArray(message.data)) return;
      const latest = message.data[message.data.length - 1];
      emitQuote(onQuote, {
        symbol: latest?.s || null,
        price: asNumber(latest?.p),
        ts: (asNumber(latest?.t) || Date.now()) || Date.now(),
        volume: asNumber(latest?.v),
        source: "Finnhub",
        raw: message,
      });
    } catch (error) {
      onError?.(error);
    }
  };

  ws.onerror = () => onError?.(new Error("Finnhub WebSocket error"));
  ws.onclose = () => onStatus?.({ connected: false, transport: "WebSocket" });

  return {
    close() {
      if (ws.readyState <= 1) {
        ws.close();
      }
    },
  };
}

function connectAlpacaStream({ symbol, symbols, apiKey, apiSecret, onQuote, onStatus, onError }) {
  ensureApiKey(apiKey, "Alpaca");
  ensureApiSecret(apiSecret, "Alpaca");
  const streamSymbols = normalizeSymbols(symbol, symbols);
  if (!streamSymbols.length) throw new Error("At least one symbol is required for Alpaca stream");

  const ws = new WebSocket("wss://stream.data.alpaca.markets/v2/iex");

  ws.onopen = () => {
    ws.send(JSON.stringify({ action: "auth", key: apiKey, secret: apiSecret }));
    ws.send(JSON.stringify({ action: "subscribe", trades: streamSymbols }));
    onStatus?.({ connected: true, transport: "WebSocket" });
  };

  ws.onmessage = (event) => {
    try {
      const payload = JSON.parse(event.data);
      const messages = Array.isArray(payload) ? payload : [payload];
      messages.forEach((message) => {
        if (message?.T !== "t") return;
        emitQuote(onQuote, {
          symbol: message?.S || null,
          price: asNumber(message?.p),
          ts: parseTimestamp(message?.t),
          volume: asNumber(message?.s),
          source: "Alpaca",
          raw: message,
        });
      });
    } catch (error) {
      onError?.(error);
    }
  };

  ws.onerror = () => onError?.(new Error("Alpaca WebSocket error"));
  ws.onclose = () => onStatus?.({ connected: false, transport: "WebSocket" });

  return {
    close() {
      if (ws.readyState <= 1) {
        ws.close();
      }
    },
  };
}

function connectTwelveDataStream({ symbol, symbols, apiKey, onQuote, onStatus, onError }) {
  ensureApiKey(apiKey, "Twelve Data");
  const streamSymbols = normalizeSymbols(symbol, symbols);
  if (!streamSymbols.length) throw new Error("At least one symbol is required for Twelve Data stream");
  const ws = new WebSocket(`wss://ws.twelvedata.com/v1/quotes/price?apikey=${encodeURIComponent(apiKey)}`);

  ws.onopen = () => {
    ws.send(JSON.stringify({ action: "subscribe", params: { symbols: streamSymbols.join(",") } }));
    onStatus?.({ connected: true, transport: "WebSocket" });
  };

  ws.onmessage = (event) => {
    try {
      const message = JSON.parse(event.data);
      emitQuote(onQuote, {
        symbol: message?.symbol || message?.event?.symbol || null,
        price: asNumber(message?.price),
        ts: parseTimestamp(message?.timestamp),
        volume: asNumber(message?.volume),
        source: "Twelve Data",
        raw: message,
      });
    } catch (error) {
      onError?.(error);
    }
  };

  ws.onerror = () => onError?.(new Error("Twelve Data WebSocket error"));
  ws.onclose = () => onStatus?.({ connected: false, transport: "WebSocket" });

  return {
    close() {
      if (ws.readyState <= 1) {
        ws.close();
      }
    },
  };
}

export function supportsWebSocket(providerId) {
  return Boolean(getProviderById(providerId)?.capabilities?.includes("WebSocket"));
}

export function createLiveQuoteStream({
  providerId,
  symbol,
  symbols,
  apiKey,
  apiSecret,
  onQuote,
  onStatus,
  onError,
}) {
  switch (providerId) {
    case "finnhub":
      return connectFinnhubStream({ symbol, symbols, apiKey, onQuote, onStatus, onError });
    case "alpaca":
      return connectAlpacaStream({ symbol, symbols, apiKey, apiSecret, onQuote, onStatus, onError });
    case "twelvedata":
      return connectTwelveDataStream({ symbol, symbols, apiKey, onQuote, onStatus, onError });
    default:
      throw new Error(`${providerId} does not support WebSocket streaming in this app`);
  }
}

export function getProviderById(providerId) {
  return LIVE_API_PROVIDERS.find((p) => p.id === providerId) || LIVE_API_PROVIDERS[0];
}
