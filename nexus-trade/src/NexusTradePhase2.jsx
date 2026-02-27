import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  BOT_STATES,
  DEFAULT_PARAMS,
  DEFAULT_RISK,
  INITIAL_CAPITAL,
  MODE_OPTIONS,
  REPLAY_SPEEDS,
  REPLAY_START_INDEX,
  STRATEGIES,
  SYMBOLS,
} from "./nexus/constants";
import { formatDate, formatDateTime, formatMoney, formatPct, isValidPrice } from "./nexus/utils";
import { buildMLForecast, generateSyntheticBars } from "./nexus/data";
import { getSignal } from "./nexus/strategies";
import { SimulatedExchange } from "./nexus/exchange";
import { runBacktest } from "./nexus/backtest";
import {
  createLiveQuoteStream,
  fetchLiveQuote,
  getProviderById,
  LIVE_API_PROVIDERS,
  supportsWebSocket,
} from "./nexus/liveProviders";
import {
  buildSessionSnapshot,
  clearActiveSession,
  exportEquityAsCsv,
  exportFillsAsCsv,
  exportSessionAsJson,
  loadActiveSession,
  saveActiveSession,
} from "./nexus/storage";
import { evaluateRiskV2 } from "./nexus/riskEngine";
import { AlpacaPaperExecutionAdapter } from "./nexus/brokerAlpaca";
import PriceChart from "./nexus/components/PriceChart";
import EquityChart from "./nexus/components/EquityChart";
import RsiChart from "./nexus/components/RsiChart";
import VolumeChart from "./nexus/components/VolumeChart";

const EXECUTION_MODES = ["Simulated Exchange", "Alpaca Paper"];

function toFixedOrDash(value, digits = 2) {
  return Number.isFinite(value) ? value.toFixed(digits) : "-";
}

function normalizeSymbol(symbol) {
  return String(symbol || "").trim().toUpperCase();
}

function parseWatchlistInput(text) {
  const parsed = String(text || "")
    .split(/[\s,]+/)
    .map(normalizeSymbol)
    .filter(Boolean);

  const deduped = Array.from(new Set(parsed));
  return deduped.filter((sym) => SYMBOLS.includes(sym));
}

function createProviderRecord(provider) {
  return {
    provider,
    submitted: 0,
    filled: 0,
    rejected: 0,
    cancelled: 0,
    slippageBps: [],
    fillDelayMs: [],
    symbols: new Set(),
  };
}

function summarizeProviderStats(statsMap) {
  return Object.values(statsMap)
    .map((row) => {
      const avgSlippageBps = row.slippageBps.length
        ? row.slippageBps.reduce((sum, x) => sum + x, 0) / row.slippageBps.length
        : 0;
      const avgFillDelayMs = row.fillDelayMs.length
        ? row.fillDelayMs.reduce((sum, x) => sum + x, 0) / row.fillDelayMs.length
        : 0;
      const fillRate = row.submitted > 0 ? row.filled / row.submitted : 0;
      return {
        provider: row.provider,
        submitted: row.submitted,
        filled: row.filled,
        rejected: row.rejected,
        cancelled: row.cancelled,
        fillRate,
        avgSlippageBps,
        avgFillDelayMs,
        symbols: Array.from(row.symbols).sort(),
      };
    })
    .sort((a, b) => b.submitted - a.submitted);
}

function serializeProviderStats(statsMap) {
  return Object.fromEntries(
    Object.entries(statsMap).map(([key, value]) => [
      key,
      {
        ...value,
        symbols: Array.from(value.symbols),
      },
    ])
  );
}

function deserializeProviderStats(raw) {
  if (!raw || typeof raw !== "object") return {};
  return Object.fromEntries(
    Object.entries(raw).map(([key, value]) => [
      key,
      {
        provider: value.provider || key,
        submitted: Number(value.submitted) || 0,
        filled: Number(value.filled) || 0,
        rejected: Number(value.rejected) || 0,
        cancelled: Number(value.cancelled) || 0,
        slippageBps: Array.isArray(value.slippageBps) ? value.slippageBps : [],
        fillDelayMs: Array.isArray(value.fillDelayMs) ? value.fillDelayMs : [],
        symbols: new Set(Array.isArray(value.symbols) ? value.symbols : []),
      },
    ])
  );
}

function summarizeTca(tcaRef) {
  const slippage = tcaRef.current.slippageBps;
  const fillDelay = tcaRef.current.fillDelayMs;
  const avgSlippageBps = slippage.length ? slippage.reduce((a, b) => a + b, 0) / slippage.length : 0;
  const avgFillDelayMs = fillDelay.length ? fillDelay.reduce((a, b) => a + b, 0) / fillDelay.length : 0;

  return {
    submittedOrders: tcaRef.current.submittedOrders,
    rejectedOrders: tcaRef.current.rejectedOrders,
    avgSlippageBps,
    avgFillDelayMs,
    fillCount: slippage.length,
  };
}

export default function NexusTradePhase2() {
  const initialBars = useMemo(() => generateSyntheticBars({ symbol: "AAPL" }), []);
  const initialReplayIndex = Math.min(REPLAY_START_INDEX, initialBars.length - 1);
  const initialPrice = initialBars[initialReplayIndex]?.close ?? initialBars[0]?.close ?? 0;

  const [mode, setMode] = useState("Backtest");
  const [symbol, setSymbol] = useState("AAPL");
  const [strategy, setStrategy] = useState("SMA Crossover");
  const [params, setParams] = useState({ ...DEFAULT_PARAMS });
  const [risk, setRisk] = useState({ ...DEFAULT_RISK });
  const [executionMode, setExecutionMode] = useState("Simulated Exchange");
  const [replaySpeed, setReplaySpeed] = useState(10);
  const [botIntervalMs, setBotIntervalMs] = useState(1000);
  const [dataFeedMode, setDataFeedMode] = useState("Replay");
  const [preferWebSocket, setPreferWebSocket] = useState(true);
  const [isChartExpanded, setIsChartExpanded] = useState(false);
  const [liveProviderId, setLiveProviderId] = useState("finnhub");
  const [liveApiKey, setLiveApiKey] = useState("");
  const [liveApiSecret, setLiveApiSecret] = useState("");

  const [multiSymbolEnabled, setMultiSymbolEnabled] = useState(false);
  const [watchlistText, setWatchlistText] = useState("AAPL,MSFT,NVDA,AMZN,TSLA");
  const [watchlistSymbols, setWatchlistSymbols] = useState(["AAPL", "MSFT", "NVDA", "AMZN", "TSLA"]);
  const [maxConcurrentBots, setMaxConcurrentBots] = useState(4);
  const [symbolBotStatus, setSymbolBotStatus] = useState({});

  const [botState, setBotState] = useState(BOT_STATES.IDLE);
  const [bars, setBars] = useState(initialBars);
  const [replayIndex, setReplayIndex] = useState(initialReplayIndex);
  const [backtest, setBacktest] = useState(() =>
    runBacktest({
      bars: initialBars,
      symbol: "AAPL",
      strategy: "SMA Crossover",
      params: DEFAULT_PARAMS,
    })
  );

  const exchangeRef = useRef(new SimulatedExchange({ initialCash: INITIAL_CAPITAL }));
  const alpacaRef = useRef(new AlpacaPaperExecutionAdapter({ apiKey: "", apiSecret: "" }));
  const [portfolio, setPortfolio] = useState(() =>
    exchangeRef.current.getPortfolio({ AAPL: initialPrice })
  );
  const [paperEquity, setPaperEquity] = useState([]);
  const [liveSignals, setLiveSignals] = useState([]);
  const [activity, setActivity] = useState([]);
  const [latestPrice, setLatestPrice] = useState(initialPrice);
  const [uptimeSec, setUptimeSec] = useState(0);
  const [replayStartedTs, setReplayStartedTs] = useState(null);
  const [replayEndedTs, setReplayEndedTs] = useState(null);
  const [riskCooldownUntilTs, setRiskCooldownUntilTs] = useState(null);
  const [riskMeta, setRiskMeta] = useState(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [tcaMetrics, setTcaMetrics] = useState({
    submittedOrders: 0,
    rejectedOrders: 0,
    avgSlippageBps: 0,
    avgFillDelayMs: 0,
    fillCount: 0,
  });
  const [providerBreakdown, setProviderBreakdown] = useState([]);

  const [liveApiStatus, setLiveApiStatus] = useState({
    connected: false,
    source: "-",
    transport: "-",
    latencyMs: null,
    lastUpdateTs: null,
    lastError: null,
    reconnects: 0,
    pollingFallback: false,
    lastSymbol: null,
  });

  const activityRef = useRef(null);
  const barsRef = useRef(bars);
  const replayIndexRef = useRef(replayIndex);
  const liveErrorRef = useRef(null);
  const cycleBusyRef = useRef(false);
  const hydratingRef = useRef(true);
  const wsReconnectRef = useRef(0);

  const barsBySymbolRef = useRef({ AAPL: initialBars });
  const replayIndexBySymbolRef = useRef({ AAPL: initialReplayIndex });
  const lastPriceBySymbolRef = useRef({ AAPL: initialPrice });
  const priceHistoryBySymbolRef = useRef({ AAPL: initialBars });

  const tcaRef = useRef({
    submittedOrders: 0,
    rejectedOrders: 0,
    slippageBps: [],
    fillDelayMs: [],
  });

  const providerStatsRef = useRef({});
  const orderMetaRef = useRef({});

  const selectedProvider = useMemo(() => getProviderById(liveProviderId), [liveProviderId]);
  const usingReplayFeed = dataFeedMode === "Replay";
  const usingLiveFeed = dataFeedMode === "Live API";

  const activeSymbols = useMemo(() => {
    const list = multiSymbolEnabled ? watchlistSymbols : [symbol];
    const merged = Array.from(new Set([symbol, ...list].map(normalizeSymbol))).filter(Boolean);
    return merged.slice(0, Math.max(1, maxConcurrentBots));
  }, [multiSymbolEnabled, watchlistSymbols, symbol, maxConcurrentBots]);

  const activeSymbolsKey = activeSymbols.join("|");

  const currentBar = bars[replayIndex] ?? bars[bars.length - 1] ?? null;
  const currentPrice = isValidPrice(currentBar?.close)
    ? currentBar.close
    : isValidPrice(latestPrice)
      ? latestPrice
      : null;
  const executionTs = currentBar?.ts ?? bars[bars.length - 1]?.ts ?? replayEndedTs ?? replayStartedTs ?? Date.now();

  const chartSignals = mode === "Backtest" ? backtest.signals : liveSignals;
  const chartEquity = mode === "Backtest" ? backtest.equity : paperEquity;
  const forecast = mode === "Backtest" ? backtest.forecast : buildMLForecast(bars.slice(0, replayIndex + 1));

  const statusColor =
    botState === BOT_STATES.RUNNING
      ? "#37d67a"
      : botState === BOT_STATES.PAUSED
        ? "#ffcc55"
        : botState === BOT_STATES.STOPPED
          ? "#ff6868"
          : "#90a3c0";

  const ensureSymbolSeries = (sym) => {
    const symbolKey = normalizeSymbol(sym);
    if (!symbolKey) return;

    if (!barsBySymbolRef.current[symbolKey]) {
      const nextBars = generateSyntheticBars({ symbol: symbolKey });
      const startIdx = Math.min(REPLAY_START_INDEX, nextBars.length - 1);
      barsBySymbolRef.current[symbolKey] = nextBars;
      replayIndexBySymbolRef.current[symbolKey] = startIdx;
      lastPriceBySymbolRef.current[symbolKey] = nextBars[startIdx]?.close ?? nextBars[0]?.close ?? 0;
      priceHistoryBySymbolRef.current[symbolKey] = nextBars;
    }
  };

  const ensureProviderRecord = (provider) => {
    const key = provider || "Unknown";
    if (!providerStatsRef.current[key]) {
      providerStatsRef.current[key] = createProviderRecord(key);
    }
    return providerStatsRef.current[key];
  };

  const refreshAnalytics = () => {
    setTcaMetrics(summarizeTca(tcaRef));
    setProviderBreakdown(summarizeProviderStats(providerStatsRef.current));
  };

  const logEvent = (msg, level = "INFO") => {
    const stamp = new Date().toLocaleTimeString();
    setActivity((prev) => [...prev.slice(-1000), { ts: stamp, msg, level }]);
  };

  const trackOrderSubmission = (provider, sym) => {
    tcaRef.current.submittedOrders += 1;
    const row = ensureProviderRecord(provider);
    row.submitted += 1;
    if (sym) row.symbols.add(sym);
    refreshAnalytics();
  };

  const trackOrderRejection = (provider, sym) => {
    tcaRef.current.rejectedOrders += 1;
    const row = ensureProviderRecord(provider);
    row.rejected += 1;
    if (sym) row.symbols.add(sym);
    refreshAnalytics();
  };

  const trackOrderCancel = (provider, sym) => {
    const row = ensureProviderRecord(provider);
    row.cancelled += 1;
    if (sym) row.symbols.add(sym);
    refreshAnalytics();
  };

  const flushFills = (fills, fallbackProvider = "Unknown") => {
    fills.forEach((fill) => {
      const meta = orderMetaRef.current[fill.orderId] || null;
      const provider = meta?.provider || fallbackProvider;
      const row = ensureProviderRecord(provider);
      row.filled += 1;
      row.symbols.add(fill.symbol);

      const slip = Number.isFinite(fill.slippageBps)
        ? fill.slippageBps
        : isValidPrice(meta?.midAtSubmit) && isValidPrice(fill.price)
          ? (fill.side === "BUY"
              ? ((fill.price - meta.midAtSubmit) / meta.midAtSubmit) * 10_000
              : ((meta.midAtSubmit - fill.price) / meta.midAtSubmit) * 10_000)
          : null;

      if (Number.isFinite(slip)) {
        row.slippageBps.push(slip);
        tcaRef.current.slippageBps.push(slip);
      }

      const fillDelayMs = Number.isFinite(fill.fillDelayMs)
        ? fill.fillDelayMs
        : Number.isFinite(meta?.submittedTs)
          ? Math.max(0, fill.ts - meta.submittedTs)
          : null;

      if (Number.isFinite(fillDelayMs)) {
        row.fillDelayMs.push(fillDelayMs);
        tcaRef.current.fillDelayMs.push(fillDelayMs);
      }

      delete orderMetaRef.current[fill.orderId];

      logEvent(
        `FILLED ${fill.side} ${fill.qty} ${fill.symbol} @ ${fill.price.toFixed(2)} (${provider}, ${toFixedOrDash(slip, 1)} bps)`
      );
    });

    if (fills.length) refreshAnalytics();
  };

  const applyWatchlistText = () => {
    const parsed = parseWatchlistInput(watchlistText);
    if (!parsed.length) {
      logEvent("Watchlist parsing produced no valid symbols.", "WARN");
      return;
    }
    setWatchlistSymbols(parsed);
    setWatchlistText(parsed.join(","));
    logEvent(`Watchlist applied: ${parsed.join(", ")}`);
  };

  const syncSelectedSymbolSeries = (sym) => {
    ensureSymbolSeries(sym);
    const nextBars = barsBySymbolRef.current[sym];
    const idx = Math.min(
      replayIndexBySymbolRef.current[sym] ?? Math.min(REPLAY_START_INDEX, nextBars.length - 1),
      nextBars.length - 1
    );

    barsRef.current = nextBars;
    setBars(nextBars);
    replayIndexRef.current = idx;
    setReplayIndex(idx);

    const px = lastPriceBySymbolRef.current[sym] ?? nextBars[idx]?.close ?? nextBars[0]?.close ?? 0;
    setLatestPrice(px);

    setBacktest(runBacktest({ bars: nextBars, symbol: sym, strategy, params }));
  };

  const buildSessionPayload = () => ({
    mode,
    symbol,
    strategy,
    params,
    risk,
    executionMode,
    replaySpeed,
    botIntervalMs,
    dataFeedMode,
    preferWebSocket,
    isChartExpanded,
    liveProviderId,
    botState,
    bars,
    replayIndex,
    paperEquity,
    liveSignals,
    activity,
    latestPrice,
    uptimeSec,
    replayStartedTs,
    replayEndedTs,
    riskCooldownUntilTs,
    riskMeta,
    tcaMetrics,
    portfolio,
    liveApiStatus,
    multiSymbolEnabled,
    watchlistText,
    watchlistSymbols,
    maxConcurrentBots,
    symbolBotStatus,
    providerBreakdown,
    barsBySymbol: barsBySymbolRef.current,
    replayIndexBySymbol: replayIndexBySymbolRef.current,
    lastPriceBySymbol: lastPriceBySymbolRef.current,
    priceHistoryBySymbol: priceHistoryBySymbolRef.current,
    simExchangeState: exchangeRef.current.serializeState(),
    alpacaState: alpacaRef.current.serializeState(),
    tcaState: tcaRef.current,
    providerStats: serializeProviderStats(providerStatsRef.current),
  });

  const persistSession = async () => {
    const snapshot = buildSessionSnapshot(buildSessionPayload());
    await saveActiveSession(snapshot);
  };

  const restoreSession = async () => {
    try {
      const saved = await loadActiveSession();
      if (!saved || saved.schemaVersion !== 1) return;

      hydratingRef.current = true;

      setMode(saved.mode ?? "Backtest");
      setSymbol(saved.symbol ?? "AAPL");
      setStrategy(saved.strategy ?? "SMA Crossover");
      setParams(saved.params ? { ...DEFAULT_PARAMS, ...saved.params } : { ...DEFAULT_PARAMS });
      setRisk(saved.risk ? { ...DEFAULT_RISK, ...saved.risk } : { ...DEFAULT_RISK });
      setExecutionMode(saved.executionMode ?? "Simulated Exchange");
      setReplaySpeed(saved.replaySpeed ?? 10);
      setBotIntervalMs(saved.botIntervalMs ?? 1000);
      setDataFeedMode(saved.dataFeedMode ?? "Replay");
      setPreferWebSocket(saved.preferWebSocket ?? true);
      setIsChartExpanded(Boolean(saved.isChartExpanded));
      setLiveProviderId(saved.liveProviderId ?? "finnhub");
      setBotState(saved.botState ?? BOT_STATES.IDLE);

      setMultiSymbolEnabled(Boolean(saved.multiSymbolEnabled));
      setWatchlistText(saved.watchlistText ?? "AAPL,MSFT,NVDA,AMZN,TSLA");
      setWatchlistSymbols(Array.isArray(saved.watchlistSymbols) && saved.watchlistSymbols.length
        ? saved.watchlistSymbols
        : ["AAPL", "MSFT", "NVDA", "AMZN", "TSLA"]);
      setMaxConcurrentBots(Number(saved.maxConcurrentBots) || 4);
      setSymbolBotStatus(saved.symbolBotStatus && typeof saved.symbolBotStatus === "object" ? saved.symbolBotStatus : {});

      if (saved.barsBySymbol && typeof saved.barsBySymbol === "object") {
        barsBySymbolRef.current = saved.barsBySymbol;
      }
      if (saved.replayIndexBySymbol && typeof saved.replayIndexBySymbol === "object") {
        replayIndexBySymbolRef.current = saved.replayIndexBySymbol;
      }
      if (saved.lastPriceBySymbol && typeof saved.lastPriceBySymbol === "object") {
        lastPriceBySymbolRef.current = saved.lastPriceBySymbol;
      }

      const symbolKey = saved.symbol ?? "AAPL";
      ensureSymbolSeries(symbolKey);
      syncSelectedSymbolSeries(symbolKey);

      setPaperEquity(Array.isArray(saved.paperEquity) ? saved.paperEquity : []);
      setLiveSignals(Array.isArray(saved.liveSignals) ? saved.liveSignals : []);
      setActivity(Array.isArray(saved.activity) ? saved.activity : []);
      setLatestPrice(saved.latestPrice ?? lastPriceBySymbolRef.current[symbolKey] ?? 0);
      setUptimeSec(Number(saved.uptimeSec) || 0);
      setReplayStartedTs(saved.replayStartedTs ?? null);
      setReplayEndedTs(saved.replayEndedTs ?? null);
      setRiskCooldownUntilTs(saved.riskCooldownUntilTs ?? null);
      setRiskMeta(saved.riskMeta ?? null);
      setTcaMetrics(saved.tcaMetrics ?? summarizeTca(tcaRef));
      setLiveApiStatus(saved.liveApiStatus ?? liveApiStatus);
      setProviderBreakdown(Array.isArray(saved.providerBreakdown) ? saved.providerBreakdown : []);

      if (saved.tcaState) {
        tcaRef.current = {
          submittedOrders: Number(saved.tcaState.submittedOrders) || 0,
          rejectedOrders: Number(saved.tcaState.rejectedOrders) || 0,
          slippageBps: Array.isArray(saved.tcaState.slippageBps) ? saved.tcaState.slippageBps : [],
          fillDelayMs: Array.isArray(saved.tcaState.fillDelayMs) ? saved.tcaState.fillDelayMs : [],
        };
      }

      if (saved.providerStats) {
        providerStatsRef.current = deserializeProviderStats(saved.providerStats);
      }

      priceHistoryBySymbolRef.current =
        saved.priceHistoryBySymbol && typeof saved.priceHistoryBySymbol === "object"
          ? saved.priceHistoryBySymbol
          : barsBySymbolRef.current;

      if (saved.simExchangeState) {
        exchangeRef.current.restoreState(saved.simExchangeState);
      }
      if (saved.alpacaState) {
        alpacaRef.current.restoreState(saved.alpacaState);
      }

      if (saved.portfolio) {
        setPortfolio(saved.portfolio);
      } else {
        setPortfolio(exchangeRef.current.getPortfolio(lastPriceBySymbolRef.current));
      }

      setBacktest(
        runBacktest({
          bars: barsBySymbolRef.current[symbolKey],
          symbol: symbolKey,
          strategy: saved.strategy ?? "SMA Crossover",
          params: saved.params ? { ...DEFAULT_PARAMS, ...saved.params } : DEFAULT_PARAMS,
        })
      );

      refreshAnalytics();
      logEvent("Previous session restored from IndexedDB.");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logEvent(`Session restore failed: ${message}`, "WARN");
    } finally {
      hydratingRef.current = false;
      setSessionReady(true);
    }
  };

  useEffect(() => {
    void restoreSession();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!activityRef.current) return;
    activityRef.current.scrollTop = activityRef.current.scrollHeight;
  }, [activity]);

  useEffect(() => {
    alpacaRef.current.setCredentials({ apiKey: liveApiKey.trim(), apiSecret: liveApiSecret.trim() });
  }, [liveApiKey, liveApiSecret]);

  useEffect(() => {
    replayIndexRef.current = replayIndex;
  }, [replayIndex]);

  useEffect(() => {
    barsRef.current = bars;
    barsBySymbolRef.current[symbol] = bars;
    replayIndexBySymbolRef.current[symbol] = replayIndex;
    lastPriceBySymbolRef.current[symbol] = latestPrice;
    priceHistoryBySymbolRef.current[symbol] = bars;
  }, [bars, replayIndex, latestPrice, symbol]);

  useEffect(() => {
    if (!sessionReady || hydratingRef.current) return;
    const timer = setTimeout(() => {
      void persistSession().catch(() => {});
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    sessionReady,
    mode,
    symbol,
    strategy,
    params,
    risk,
    executionMode,
    replaySpeed,
    botIntervalMs,
    dataFeedMode,
    preferWebSocket,
    isChartExpanded,
    liveProviderId,
    botState,
    bars,
    replayIndex,
    paperEquity,
    liveSignals,
    activity,
    latestPrice,
    uptimeSec,
    replayStartedTs,
    replayEndedTs,
    riskCooldownUntilTs,
    riskMeta,
    portfolio,
    liveApiStatus,
    tcaMetrics,
    providerBreakdown,
    multiSymbolEnabled,
    watchlistText,
    watchlistSymbols,
    maxConcurrentBots,
    symbolBotStatus,
  ]);

  useEffect(() => {
    if (!sessionReady || hydratingRef.current) return;
    ensureSymbolSeries(symbol);
    syncSelectedSymbolSeries(symbol);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionReady, symbol, strategy, params]);

  useEffect(() => {
    if (!sessionReady || hydratingRef.current) return;
    activeSymbols.forEach((sym) => ensureSymbolSeries(sym));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionReady, activeSymbolsKey]);

  const runBacktestNow = () => {
    const result = runBacktest({ bars, symbol, strategy, params });
    setBacktest(result);
    logEvent(`Backtest completed | Return ${formatPct(result.metrics.totalReturn)} | Sharpe ${result.metrics.sharpe.toFixed(2)}`);
  };

  const updatePortfolioSnapshot = async (ts) => {
    if (executionMode === "Alpaca Paper") {
      const snapshot = await alpacaRef.current.getPortfolio();
      alpacaRef.current.markEquity(ts, snapshot);
      setPortfolio(snapshot);
      setPaperEquity([...alpacaRef.current.equityHistory]);
      return snapshot;
    }

    const marks = { ...lastPriceBySymbolRef.current };
    const snapshot = exchangeRef.current.getPortfolio(marks);
    setPortfolio(snapshot);
    setPaperEquity([...exchangeRef.current.equityHistory]);
    return snapshot;
  };

  const submitOrder = async (order, context = {}) => {
    const provider = context.provider || (usingLiveFeed ? selectedProvider.label : "Synthetic Replay");
    trackOrderSubmission(provider, order.symbol);

    let orderId;
    if (executionMode === "Alpaca Paper") {
      orderId = await alpacaRef.current.submitOrder(order);
    } else {
      orderId = exchangeRef.current.submitOrder({ ...order, submittedTs: context.submittedTs ?? Date.now() });
    }

    orderMetaRef.current[orderId] = {
      provider,
      symbol: order.symbol,
      side: order.side,
      midAtSubmit: context.midAtSubmit,
      submittedTs: context.submittedTs ?? Date.now(),
    };

    return orderId;
  };

  const reconcileFills = async (bar) => {
    if (executionMode === "Alpaca Paper") {
      return alpacaRef.current.reconcileFills();
    }
    return exchangeRef.current.processOrders(bar, bar.volume);
  };

  const evaluateRisk = async (price, ts, tradeSymbol) => {
    const snapshot =
      executionMode === "Alpaca Paper"
        ? await alpacaRef.current.getPortfolio()
        : exchangeRef.current.getPortfolio(lastPriceBySymbolRef.current);

    setPortfolio(snapshot);

    const gate = evaluateRiskV2({
      symbol: tradeSymbol,
      price,
      risk,
      portfolio: snapshot,
      equityHistory:
        executionMode === "Alpaca Paper" ? alpacaRef.current.equityHistory : exchangeRef.current.equityHistory,
      priceHistoryBySymbol: priceHistoryBySymbolRef.current,
      nowTs: ts,
      cooldownUntilTs: riskCooldownUntilTs,
    });

    setRiskMeta(gate.meta ? { ...gate.meta, symbol: tradeSymbol } : null);
    return gate;
  };

  const killSwitch = async (reason = "Manual kill switch") => {
    try {
      if (executionMode === "Alpaca Paper") {
        await alpacaRef.current.closeAllPositions();
        const fills = await alpacaRef.current.reconcileFills();
        flushFills(fills, "Alpaca");
        const snapshot = await alpacaRef.current.getPortfolio();
        setPortfolio(snapshot);
        setPaperEquity([...alpacaRef.current.equityHistory]);
      } else {
        const ex = exchangeRef.current;
        const before = ex.getPortfolio(lastPriceBySymbolRef.current);

        for (const row of before.positions) {
          const px = isValidPrice(lastPriceBySymbolRef.current[row.symbol])
            ? lastPriceBySymbolRef.current[row.symbol]
            : row.mark;

          if (!isValidPrice(px)) {
            logEvent(`KILL SWITCH skipped ${row.symbol}: invalid execution price`, "WARN");
            continue;
          }

          const orderId = ex.submitOrder({
            symbol: row.symbol,
            side: "SELL",
            qty: row.shares,
            type: "MARKET",
            clientTag: "kill",
            submittedTs: executionTs,
          });

          orderMetaRef.current[orderId] = {
            provider: usingLiveFeed ? selectedProvider.label : "Synthetic Replay",
            symbol: row.symbol,
            side: "SELL",
            midAtSubmit: px,
            submittedTs: executionTs,
          };

          const fills = ex.processOrders(
            { ts: executionTs, symbol: row.symbol, open: px, high: px, low: px, close: px, volume: 2_000_000 },
            2_000_000
          );
          flushFills(fills, usingLiveFeed ? selectedProvider.label : "Synthetic Replay");
        }

        setPortfolio(ex.getPortfolio(lastPriceBySymbolRef.current));
        setPaperEquity([...ex.equityHistory]);
      }

      setBotState(BOT_STATES.STOPPED);
      setReplayEndedTs(executionTs);
      logEvent(`KILL SWITCH ACTIVATED: ${reason}`, "WARN");
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logEvent(`Kill switch failed: ${message}`, "WARN");
    }
  };

  const manualClosePosition = async (sym, qty) => {
    const position = portfolio.positions.find((p) => p.symbol === sym);
    const px = isValidPrice(lastPriceBySymbolRef.current[sym])
      ? lastPriceBySymbolRef.current[sym]
      : position?.mark;

    if (!isValidPrice(px)) {
      logEvent(`Manual close blocked for ${sym}: invalid market price`, "WARN");
      return;
    }

    const provider = usingLiveFeed ? selectedProvider.label : "Synthetic Replay";

    try {
      const orderId = await submitOrder(
        {
          symbol: sym,
          side: "SELL",
          qty,
          type: "MARKET",
          clientTag: "manual",
        },
        {
          submittedTs: executionTs,
          provider,
          midAtSubmit: px,
        }
      );

      logEvent(`ORDER SUBMITTED ${orderId}: SELL ${qty} ${sym} @ MARKET (${px.toFixed(2)})`);
      const fills = await reconcileFills({
        ts: executionTs,
        symbol: sym,
        open: px,
        high: px,
        low: px,
        close: px,
        volume: 1_500_000,
      });
      flushFills(fills, provider);
      await updatePortfolioSnapshot(executionTs);
      logEvent(`Manual override: closed ${qty} ${sym}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logEvent(`Manual close failed: ${message}`, "WARN");
    }
  };

  const cancelPendingOrder = async (orderId, sym) => {
    const meta = orderMetaRef.current[orderId] || null;
    const provider = meta?.provider || (usingLiveFeed ? selectedProvider.label : "Synthetic Replay");

    try {
      if (executionMode === "Alpaca Paper") {
        await alpacaRef.current.cancelOrder(orderId);
        const snapshot = await alpacaRef.current.getPortfolio();
        setPortfolio(snapshot);
      } else {
        const ok = exchangeRef.current.cancelOrder(orderId);
        if (!ok) {
          logEvent(`Cancel failed for ${orderId}: not pending`, "WARN");
          return;
        }
        setPortfolio(exchangeRef.current.getPortfolio(lastPriceBySymbolRef.current));
      }

      trackOrderCancel(provider, sym || meta?.symbol || null);
      delete orderMetaRef.current[orderId];
      logEvent(`Order cancelled: ${orderId}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logEvent(`Cancel failed for ${orderId}: ${message}`, "WARN");
    }
  };

  const runBotCycleOnSymbol = async ({
    tradeSymbol,
    bar,
    windowBars,
    provider,
    markEquity,
  }) => {
    if (!isValidPrice(bar.close)) {
      logEvent(`Invalid market price for ${tradeSymbol} at ${formatDate(bar.ts)}; pausing bot.`, "WARN");
      setBotState(BOT_STATES.PAUSED);
      return;
    }

    const signal = getSignal(strategy, params, windowBars);
    setSymbolBotStatus((prev) => ({
      ...prev,
      [tradeSymbol]: {
        ts: bar.ts,
        price: bar.close,
        action: signal.action,
        reason: signal.reason,
      },
    }));

    logEvent(
      `Checking ${tradeSymbol} on ${formatDate(bar.ts)} @ ${bar.close.toFixed(2)} | ${signal.action} (${signal.reason})`
    );

    if (executionMode === "Simulated Exchange" && markEquity) {
      exchangeRef.current.markEquity(bar.ts, lastPriceBySymbolRef.current);
    }

    const snapshotBefore =
      executionMode === "Alpaca Paper"
        ? await alpacaRef.current.getPortfolio()
        : exchangeRef.current.getPortfolio(lastPriceBySymbolRef.current);
    setPortfolio(snapshotBefore);

    const openPosition = snapshotBefore.positions.find((p) => p.symbol === tradeSymbol);
    if (openPosition && openPosition.shares > 0) {
      const stopPx = openPosition.avgCost * (1 - risk.stopLossPct / 100);
      const tpPx = openPosition.avgCost * (1 + risk.takeProfitPct / 100);

      if (bar.low <= stopPx && isValidPrice(stopPx)) {
        const orderId = await submitOrder(
          {
            symbol: tradeSymbol,
            side: "SELL",
            qty: openPosition.shares,
            type: "MARKET",
            clientTag: "stoploss",
          },
          {
            submittedTs: bar.ts,
            provider,
            midAtSubmit: stopPx,
          }
        );
        logEvent(`Stop loss triggered ${tradeSymbol} @ ${stopPx.toFixed(2)} | ${orderId}`, "WARN");
      } else if (bar.high >= tpPx && isValidPrice(tpPx)) {
        const orderId = await submitOrder(
          {
            symbol: tradeSymbol,
            side: "SELL",
            qty: openPosition.shares,
            type: "LIMIT",
            limitPrice: tpPx,
            clientTag: "takeprofit",
          },
          {
            submittedTs: bar.ts,
            provider,
            midAtSubmit: tpPx,
          }
        );
        logEvent(`Take profit target placed ${tradeSymbol} @ ${tpPx.toFixed(2)} | ${orderId}`);
      }
    }

    if (signal.action !== "HOLD") {
      const gate = await evaluateRisk(bar.close, bar.ts, tradeSymbol);

      if (!gate.ok) {
        trackOrderRejection(provider, tradeSymbol);
        logEvent(`Risk filter rejected ${tradeSymbol}: ${gate.reason}`, "WARN");
        if (gate.hardStop) {
          const cooldownMs = Math.max(1, risk.cooldownMinutes || 60) * 60_000;
          setRiskCooldownUntilTs(bar.ts + cooldownMs);
          await killSwitch(gate.reason);
          return;
        }
      } else if (signal.action === "BUY") {
        const qty = Math.max(0, gate.maxBuyQty || 0);
        if (qty > 0) {
          const orderId = await submitOrder(
            {
              symbol: tradeSymbol,
              side: "BUY",
              qty,
              type: "MARKET",
              clientTag: "signal",
            },
            {
              submittedTs: bar.ts,
              provider,
              midAtSubmit: bar.close,
            }
          );

          setLiveSignals((prev) => [...prev.slice(-1200), { ts: bar.ts, side: "BUY", price: bar.close, symbol: tradeSymbol }]);
          logEvent(`ORDER SUBMITTED ${orderId}: BUY ${qty} ${tradeSymbol} @ MARKET (${bar.close.toFixed(2)})`);

          if (executionMode === "Simulated Exchange") {
            await submitOrder(
              {
                symbol: tradeSymbol,
                side: "SELL",
                qty,
                type: "TRAILING_STOP",
                trailingPct: risk.trailingStopPct,
                clientTag: "trail",
              },
              {
                submittedTs: bar.ts,
                provider,
                midAtSubmit: bar.close,
              }
            );
          }
        }
      } else {
        const positionToClose = snapshotBefore.positions.find((p) => p.symbol === tradeSymbol);
        if (positionToClose && positionToClose.shares > 0) {
          const orderId = await submitOrder(
            {
              symbol: tradeSymbol,
              side: "SELL",
              qty: positionToClose.shares,
              type: "MARKET",
              clientTag: "signal",
            },
            {
              submittedTs: bar.ts,
              provider,
              midAtSubmit: bar.close,
            }
          );

          setLiveSignals((prev) => [...prev.slice(-1200), { ts: bar.ts, side: "SELL", price: bar.close, symbol: tradeSymbol }]);
          logEvent(
            `ORDER SUBMITTED ${orderId}: SELL ${positionToClose.shares} ${tradeSymbol} @ MARKET (${bar.close.toFixed(2)})`
          );
        }
      }
    }

    const fills = await reconcileFills(bar);
    flushFills(fills, provider);
    await updatePortfolioSnapshot(bar.ts);

    if (tradeSymbol === symbol) {
      setLatestPrice(bar.close);
    }
  };

  const pushQuoteBar = async ({ quote, transport, provider }) => {
    const tradeSymbol = normalizeSymbol(quote.symbol) || symbol;
    ensureSymbolSeries(tradeSymbol);

    const prevBars = barsBySymbolRef.current[tradeSymbol];
    const lastBar = prevBars[prevBars.length - 1] || null;
    const baseTs = quote.ts || Date.now();
    const ts = lastBar && baseTs <= lastBar.ts ? lastBar.ts + 60_000 : baseTs;
    const open = isValidPrice(lastBar?.close) ? lastBar.close : quote.price;
    const high = Math.max(open, quote.price);
    const low = Math.min(open, quote.price);
    const volume = Number.isFinite(quote.volume) ? quote.volume : lastBar?.volume ?? 1_000_000;

    const liveBar = {
      ts,
      symbol: tradeSymbol,
      open,
      high,
      low,
      close: quote.price,
      volume,
    };

    const nextBars = [...prevBars, liveBar].slice(-1500);
    barsBySymbolRef.current[tradeSymbol] = nextBars;
    priceHistoryBySymbolRef.current[tradeSymbol] = nextBars;
    replayIndexBySymbolRef.current[tradeSymbol] = nextBars.length - 1;
    lastPriceBySymbolRef.current[tradeSymbol] = quote.price;

    if (tradeSymbol === symbol) {
      barsRef.current = nextBars;
      setBars(nextBars);
      replayIndexRef.current = nextBars.length - 1;
      setReplayIndex(nextBars.length - 1);
      setLatestPrice(quote.price);
    }

    await runBotCycleOnSymbol({
      tradeSymbol,
      bar: liveBar,
      windowBars: nextBars,
      provider,
      markEquity: false,
    });

    setLiveApiStatus((prev) => ({
      ...prev,
      connected: true,
      source: quote.source || provider,
      transport,
      latencyMs: quote.ts ? Math.max(0, Date.now() - quote.ts) : null,
      lastUpdateTs: ts,
      lastError: null,
      pollingFallback: transport !== "WebSocket",
      lastSymbol: tradeSymbol,
    }));
    liveErrorRef.current = null;
  };

  const startBot = () => {
    if (mode === "Backtest") {
      logEvent("Switch mode to Paper Trade or Live Trade to run bot loop.", "WARN");
      return;
    }

    if (usingLiveFeed) {
      if (!liveApiKey.trim()) {
        logEvent(`Provide ${selectedProvider.label} API key before starting live feed.`, "WARN");
        return;
      }
      if (selectedProvider.requiresSecret && !liveApiSecret.trim()) {
        logEvent(`Provide ${selectedProvider.label} API secret before starting live feed.`, "WARN");
        return;
      }
    }

    if (executionMode === "Alpaca Paper") {
      if (!liveApiKey.trim() || !liveApiSecret.trim()) {
        logEvent("Alpaca Paper mode requires both API key and API secret.", "WARN");
        return;
      }
      if (liveProviderId !== "alpaca") {
        logEvent("Alpaca Paper execution selected with non-Alpaca data feed. Orders route to Alpaca; feed may differ.", "WARN");
      }
    }

    activeSymbols.forEach((sym) => ensureSymbolSeries(sym));

    const startSym = symbol;
    const series = barsBySymbolRef.current[startSym];
    const startIdx = replayIndexBySymbolRef.current[startSym] ?? Math.min(REPLAY_START_INDEX, series.length - 1);
    const startBar = series[startIdx];

    setReplayStartedTs(startBar?.ts ?? Date.now());
    setReplayEndedTs(null);
    setBotState(BOT_STATES.RUNNING);

    logEvent(
      `${usingLiveFeed ? "Live feed started" : "Replay started"} at ${formatDateTime(startBar?.ts ?? Date.now())} | Active symbols: ${activeSymbols.join(", ")}`
    );
  };

  const pauseBot = () => {
    setBotState(BOT_STATES.PAUSED);
    logEvent("Bot paused");
  };

  const stopBot = () => {
    setBotState(BOT_STATES.STOPPED);
    setReplayEndedTs(currentBar?.ts ?? executionTs);
    logEvent("Bot stopped");
  };

  useEffect(() => {
    if (botState !== BOT_STATES.RUNNING || mode === "Backtest" || !usingReplayFeed) return;

    const tickMs = Math.max(80, Math.floor(botIntervalMs / replaySpeed));
    const id = setInterval(() => {
      if (cycleBusyRef.current) return;
      cycleBusyRef.current = true;

      void (async () => {
        try {
          const runSymbols = activeSymbols;
          let allEnded = true;
          let progressed = false;

          for (let i = 0; i < runSymbols.length; i += 1) {
            const tradeSymbol = runSymbols[i];
            ensureSymbolSeries(tradeSymbol);
            const series = barsBySymbolRef.current[tradeSymbol];
            const idx = replayIndexBySymbolRef.current[tradeSymbol] ?? Math.min(REPLAY_START_INDEX, series.length - 1);
            const next = Math.min(idx + 1, series.length - 1);
            const bar = series[next];
            if (!bar) {
              allEnded = false;
              continue;
            }

            replayIndexBySymbolRef.current[tradeSymbol] = next;
            if (next > idx) progressed = true;
            if (next < series.length - 1) allEnded = false;

            lastPriceBySymbolRef.current[tradeSymbol] = bar.close;

            if (tradeSymbol === symbol) {
              replayIndexRef.current = next;
              setReplayIndex(next);
              setBars(series);
              barsRef.current = series;
              setLatestPrice(bar.close);
            }

            const windowBars = series.slice(0, next + 1);
            await runBotCycleOnSymbol({
              tradeSymbol,
              bar,
              windowBars,
              provider: "Synthetic Replay",
              markEquity: i === 0,
            });
          }

          if (progressed) {
            setUptimeSec((x) => x + tickMs / 1000);
          }

          if (allEnded) {
            const selectedBars = barsBySymbolRef.current[symbol] || [];
            const selectedIdx = replayIndexBySymbolRef.current[symbol] ?? (selectedBars.length - 1);
            const finalBar = selectedBars[selectedIdx] || selectedBars[selectedBars.length - 1] || null;
            setReplayEndedTs(finalBar?.ts ?? Date.now());
            setBotState(BOT_STATES.PAUSED);
            logEvent(`Replay ended at ${formatDateTime(finalBar?.ts ?? Date.now())}`, "WARN");
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          logEvent(`Replay cycle error: ${message}`, "WARN");
          setBotState(BOT_STATES.PAUSED);
        } finally {
          cycleBusyRef.current = false;
        }
      })();
    }, tickMs);

    return () => clearInterval(id);
  }, [botState, mode, botIntervalMs, replaySpeed, usingReplayFeed, activeSymbolsKey, symbol, strategy, params, risk, executionMode]);

  useEffect(() => {
    if (botState !== BOT_STATES.RUNNING || mode === "Backtest" || !usingLiveFeed) return;

    const tickMs = Math.max(400, botIntervalMs);
    let pollId = null;
    let wsStream = null;
    let heartbeatId = null;
    let wsLastQuoteTs = 0;

    const runSymbols = activeSymbols;

    const stopPolling = () => {
      if (pollId) {
        clearInterval(pollId);
        pollId = null;
      }
    };

    const startPolling = () => {
      if (pollId) return;

      pollId = setInterval(() => {
        if (cycleBusyRef.current) return;
        cycleBusyRef.current = true;

        void (async () => {
          try {
            const results = await Promise.allSettled(
              runSymbols.map((tradeSymbol) =>
                fetchLiveQuote({
                  providerId: liveProviderId,
                  symbol: tradeSymbol,
                  apiKey: liveApiKey.trim(),
                  apiSecret: liveApiSecret.trim(),
                })
              )
            );

            let successful = 0;
            for (let i = 0; i < results.length; i += 1) {
              const tradeSymbol = runSymbols[i];
              const result = results[i];
              if (result.status === "fulfilled") {
                const quote = { ...result.value, symbol: tradeSymbol };
                if (!isValidPrice(quote.price)) continue;
                await pushQuoteBar({
                  quote,
                  transport: "REST",
                  provider: selectedProvider.label,
                });
                successful += 1;
              } else {
                const message = result.reason instanceof Error ? result.reason.message : String(result.reason);
                const key = `${tradeSymbol}:${message}`;
                if (liveErrorRef.current !== key) {
                  logEvent(`Live API error (${selectedProvider.label}, ${tradeSymbol}): ${message}`, "WARN");
                  liveErrorRef.current = key;
                }
              }
            }

            if (successful > 0) {
              setUptimeSec((x) => x + tickMs / 1000);
            }
          } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            setLiveApiStatus((prev) => ({
              ...prev,
              connected: false,
              lastError: message,
              transport: "REST",
            }));
            if (liveErrorRef.current !== message) {
              logEvent(`Live API error (${selectedProvider.label}): ${message}`, "WARN");
              liveErrorRef.current = message;
            }
          } finally {
            cycleBusyRef.current = false;
          }
        })();
      }, tickMs);
    };

    const setupWebSocket = () => {
      if (!preferWebSocket || !supportsWebSocket(liveProviderId)) {
        startPolling();
        return;
      }

      try {
        wsStream = createLiveQuoteStream({
          providerId: liveProviderId,
          symbols: runSymbols,
          apiKey: liveApiKey.trim(),
          apiSecret: liveApiSecret.trim(),
          onStatus: (status) => {
            setLiveApiStatus((prev) => ({
              ...prev,
              connected: status.connected,
              transport: status.transport || "WebSocket",
              source: selectedProvider.label,
              reconnects: wsReconnectRef.current,
            }));

            if (!status.connected) {
              wsReconnectRef.current += 1;
              setLiveApiStatus((prev) => ({ ...prev, reconnects: wsReconnectRef.current }));
              startPolling();
            } else {
              stopPolling();
            }
          },
          onQuote: (incoming) => {
            wsLastQuoteTs = Date.now();
            if (cycleBusyRef.current) return;
            cycleBusyRef.current = true;

            void (async () => {
              try {
                const tradeSymbol = normalizeSymbol(incoming.symbol) || runSymbols[0];
                if (!tradeSymbol) return;
                await pushQuoteBar({
                  quote: { ...incoming, symbol: tradeSymbol },
                  transport: "WebSocket",
                  provider: selectedProvider.label,
                });
                setUptimeSec((x) => x + Math.max(0.1, tickMs / 1000 / Math.max(1, runSymbols.length)));
              } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                logEvent(`WebSocket quote handling error: ${message}`, "WARN");
              } finally {
                cycleBusyRef.current = false;
              }
            })();
          },
          onError: (error) => {
            const message = error instanceof Error ? error.message : String(error);
            if (liveErrorRef.current !== message) {
              logEvent(`WebSocket error (${selectedProvider.label}): ${message}`, "WARN");
              liveErrorRef.current = message;
            }
            setLiveApiStatus((prev) => ({
              ...prev,
              connected: false,
              lastError: message,
              transport: "WebSocket",
            }));
            startPolling();
          },
        });

        heartbeatId = setInterval(() => {
          if (!wsLastQuoteTs) return;
          if (Date.now() - wsLastQuoteTs > tickMs * 6) {
            startPolling();
            setLiveApiStatus((prev) => ({ ...prev, pollingFallback: true }));
          }
        }, Math.max(1000, tickMs));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        logEvent(`WebSocket setup failed, falling back to REST: ${message}`, "WARN");
        startPolling();
      }
    };

    setupWebSocket();

    return () => {
      stopPolling();
      if (heartbeatId) clearInterval(heartbeatId);
      if (wsStream) wsStream.close();
    };
  }, [
    botState,
    mode,
    usingLiveFeed,
    botIntervalMs,
    liveProviderId,
    liveApiKey,
    liveApiSecret,
    activeSymbolsKey,
    strategy,
    params,
    risk,
    selectedProvider.label,
    executionMode,
    preferWebSocket,
  ]);

  const todayPnl = portfolio.dailyPnL;
  const totalUnrealized = portfolio.positions.reduce((a, b) => a + b.unrealizedPnL, 0);
  const selectedSymbolPosition = portfolio.positions.find((p) => p.symbol === symbol);
  const metrics = backtest.metrics;
  const nextCheckSeconds = usingReplayFeed
    ? Math.max(80, Math.floor(botIntervalMs / replaySpeed)) / 1000
    : Math.max(400, botIntervalMs) / 1000;
  const layoutColumns = isChartExpanded ? "minmax(0,1fr)" : "330px minmax(0,1fr) 360px";

  const grossExposure = portfolio.positions.reduce((sum, row) => sum + row.marketValue, 0);
  const portfolioBudgetValue = portfolio.equity * ((risk.portfolioMaxExposurePct ?? 100) / 100);

  const handleExportJson = () => {
    const snapshot = buildSessionSnapshot(buildSessionPayload());
    exportSessionAsJson(snapshot, `nexus-session-${Date.now()}.json`);
  };

  const handleExportFillsCsv = () => {
    exportFillsAsCsv(portfolio.fills || [], `nexus-fills-${Date.now()}.csv`);
  };

  const handleExportEquityCsv = () => {
    exportEquityAsCsv(chartEquity || [], `nexus-equity-${Date.now()}.csv`);
  };

  const handleClearSession = async () => {
    await clearActiveSession();
    logEvent("Saved session cleared from IndexedDB.");
  };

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
        .input, .select, .textarea { width: 100%; background: #0c1623; color: #d6e4fd; border: 1px solid #2e4461; border-radius: 6px; padding: 6px 8px; }
        .feed-item { font-size: 12px; padding: 4px 0; border-bottom: 1px dashed #1d2d44; }
        .metric { background: #0b1421; border: 1px solid #203652; border-radius: 8px; padding: 7px; }
      `}</style>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={{ fontSize: 21, fontWeight: 800, letterSpacing: "0.08em" }}>NEXUS TRADE</div>
        <div className="row" style={{ gap: 16 }}>
          <button className="btn" onClick={() => setIsChartExpanded((v) => !v)}>
            {isChartExpanded ? "Exit Graph Expand" : "Expand Graphs"}
          </button>
          <div>
            Bot: <span style={{ color: statusColor, fontWeight: 700 }}>{botState}</span>
          </div>
          <div>
            Mode: <strong>{mode}</strong>
          </div>
          <div>
            Engine: <strong>{executionMode}</strong>
          </div>
          <div>
            Equity: <strong>{formatMoney(portfolio.equity)}</strong>
          </div>
        </div>
      </div>

      <div style={{ marginBottom: 8, color: "#f8cba9", fontSize: 12 }}>
        This is a simulation tool for educational purposes. Past performance does not guarantee future results. Trading involves risk of loss.
      </div>

      <div style={{ display: "grid", gridTemplateColumns: layoutColumns, gap: 10 }}>
        {!isChartExpanded ? (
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
              <div style={{ fontSize: 12, marginBottom: 4 }}>Execution Engine</div>
              <select className="select" value={executionMode} onChange={(e) => setExecutionMode(e.target.value)}>
                {EXECUTION_MODES.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </div>

            <div style={{ marginTop: 8 }}>
              <div style={{ fontSize: 12, marginBottom: 4 }}>Primary Chart Symbol</div>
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
              <div className="title">Multi-Symbol Bots</div>
              <label style={{ display: "flex", marginTop: 6, fontSize: 12, gap: 8, alignItems: "center" }}>
                <input
                  type="checkbox"
                  checked={multiSymbolEnabled}
                  onChange={(e) => setMultiSymbolEnabled(e.target.checked)}
                />
                Run concurrent bots across watchlist
              </label>
              <div style={{ marginTop: 6, fontSize: 12, marginBottom: 4 }}>Watchlist (comma-separated)</div>
              <input
                className="input"
                value={watchlistText}
                onChange={(e) => setWatchlistText(e.target.value)}
                placeholder="AAPL,MSFT,NVDA,AMZN"
              />
              <div className="row" style={{ marginTop: 6 }}>
                <input
                  className="input"
                  type="number"
                  min="1"
                  max="20"
                  value={maxConcurrentBots}
                  onChange={(e) => setMaxConcurrentBots(Math.max(1, +e.target.value || 1))}
                  title="max concurrent bots"
                />
                <button className="btn" onClick={applyWatchlistText}>Apply Watchlist</button>
              </div>
              <div style={{ marginTop: 6, fontSize: 11, color: "#8fa7cc" }}>
                Active symbols ({activeSymbols.length}): {activeSymbols.join(", ")}
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="title">Strategy Params</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6 }}>
                <input className="input" type="number" value={params.smaShort} onChange={(e) => setParams((p) => ({ ...p, smaShort: +e.target.value }))} title="SMA short" />
                <input className="input" type="number" value={params.smaLong} onChange={(e) => setParams((p) => ({ ...p, smaLong: +e.target.value }))} title="SMA long" />
                <input className="input" type="number" value={params.rsiOversold} onChange={(e) => setParams((p) => ({ ...p, rsiOversold: +e.target.value }))} title="RSI oversold" />
                <input className="input" type="number" value={params.rsiOverbought} onChange={(e) => setParams((p) => ({ ...p, rsiOverbought: +e.target.value }))} title="RSI overbought" />
                <input className="input" type="number" value={params.bbPeriod} onChange={(e) => setParams((p) => ({ ...p, bbPeriod: +e.target.value }))} title="BB period" />
                <input className="input" type="number" step="0.1" value={params.bbStd} onChange={(e) => setParams((p) => ({ ...p, bbStd: +e.target.value }))} title="BB std dev" />
              </div>
              <button className="btn" style={{ width: "100%", marginTop: 8 }} onClick={runBacktestNow}>Run Backtest</button>
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="title">Risk Controls</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginTop: 6 }}>
                <input className="input" type="number" value={risk.portfolioMaxExposurePct} onChange={(e) => setRisk((r) => ({ ...r, portfolioMaxExposurePct: +e.target.value }))} title="Portfolio max exposure %" />
                <input className="input" type="number" value={risk.perSymbolRiskBudgetPct} onChange={(e) => setRisk((r) => ({ ...r, perSymbolRiskBudgetPct: +e.target.value }))} title="Per-symbol budget %" />
                <input className="input" type="number" value={risk.maxOpenPositions} onChange={(e) => setRisk((r) => ({ ...r, maxOpenPositions: +e.target.value }))} title="Max open positions" />
                <input className="input" type="number" value={risk.maxPositionPct} onChange={(e) => setRisk((r) => ({ ...r, maxPositionPct: +e.target.value }))} title="Max position %" />
                <input className="input" type="number" value={risk.sectorMaxExposurePct} onChange={(e) => setRisk((r) => ({ ...r, sectorMaxExposurePct: +e.target.value }))} title="Sector cap %" />
                <input className="input" type="number" step="0.01" value={risk.maxCorrelation} onChange={(e) => setRisk((r) => ({ ...r, maxCorrelation: +e.target.value }))} title="Max correlation" />
                <input className="input" type="number" value={risk.targetVolatilityPct} onChange={(e) => setRisk((r) => ({ ...r, targetVolatilityPct: +e.target.value }))} title="Target vol %" />
                <input className="input" type="number" value={risk.maxDailyLossPct} onChange={(e) => setRisk((r) => ({ ...r, maxDailyLossPct: +e.target.value }))} title="Max daily loss %" />
                <input className="input" type="number" value={risk.maxDrawdownPct} onChange={(e) => setRisk((r) => ({ ...r, maxDrawdownPct: +e.target.value }))} title="Max drawdown %" />
                <input className="input" type="number" value={risk.maxTradesPerDay} onChange={(e) => setRisk((r) => ({ ...r, maxTradesPerDay: +e.target.value }))} title="Max trades/day" />
                <input className="input" type="number" value={risk.cooldownMinutes} onChange={(e) => setRisk((r) => ({ ...r, cooldownMinutes: +e.target.value }))} title="Cooldown mins" />
                <input className="input" type="number" value={risk.stopLossPct} onChange={(e) => setRisk((r) => ({ ...r, stopLossPct: +e.target.value }))} title="Stop loss %" />
                <input className="input" type="number" value={risk.trailingStopPct} onChange={(e) => setRisk((r) => ({ ...r, trailingStopPct: +e.target.value }))} title="Trailing stop %" />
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
                <input className="input" type="number" min="100" step="100" value={botIntervalMs} onChange={(e) => setBotIntervalMs(+e.target.value)} title="Bot interval" />
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="title">Market Data</div>
              <div style={{ marginTop: 6, fontSize: 12, marginBottom: 4 }}>Feed Mode</div>
              <select className="select" value={dataFeedMode} onChange={(e) => setDataFeedMode(e.target.value)}>
                <option>Replay</option>
                <option>Live API</option>
              </select>

              {usingLiveFeed ? (
                <>
                  <div style={{ marginTop: 8, fontSize: 12, marginBottom: 4 }}>Provider</div>
                  <select className="select" value={liveProviderId} onChange={(e) => setLiveProviderId(e.target.value)}>
                    {LIVE_API_PROVIDERS.map((provider) => (
                      <option key={provider.id} value={provider.id}>
                        {provider.label} ({provider.capabilities.join("/")})
                      </option>
                    ))}
                  </select>

                  <label style={{ display: "flex", marginTop: 8, fontSize: 12, gap: 8, alignItems: "center" }}>
                    <input type="checkbox" checked={preferWebSocket} onChange={(e) => setPreferWebSocket(e.target.checked)} />
                    Prefer WebSocket (fallback to REST polling)
                  </label>

                  <div style={{ marginTop: 8, fontSize: 12, marginBottom: 4 }}>API Key (session only)</div>
                  <input className="input" type="password" value={liveApiKey} onChange={(e) => setLiveApiKey(e.target.value)} placeholder={`${selectedProvider.label} API key`} />

                  {selectedProvider.requiresSecret ? (
                    <>
                      <div style={{ marginTop: 8, fontSize: 12, marginBottom: 4 }}>API Secret (session only)</div>
                      <input className="input" type="password" value={liveApiSecret} onChange={(e) => setLiveApiSecret(e.target.value)} placeholder={`${selectedProvider.label} API secret`} />
                    </>
                  ) : null}

                  <div style={{ marginTop: 8, fontSize: 11, color: "#8fa7cc" }}>
                    Status: {liveApiStatus.connected ? "Connected" : "Disconnected"} | {liveApiStatus.transport} | Last update: {formatDateTime(liveApiStatus.lastUpdateTs)}
                  </div>
                  <div style={{ marginTop: 2, fontSize: 11, color: "#8fa7cc" }}>
                    Latency: {liveApiStatus.latencyMs == null ? "-" : `${Math.round(liveApiStatus.latencyMs)} ms`} | Reconnects: {liveApiStatus.reconnects} | Fallback: {liveApiStatus.pollingFallback ? "REST" : "No"}
                  </div>
                  <div style={{ marginTop: 2, fontSize: 11, color: "#8fa7cc" }}>
                    Last symbol update: {liveApiStatus.lastSymbol || "-"}
                  </div>
                  {liveApiStatus.lastError ? <div style={{ marginTop: 4, fontSize: 11, color: "#ff9a9a" }}>Last error: {liveApiStatus.lastError}</div> : null}
                </>
              ) : (
                <div style={{ marginTop: 8, fontSize: 11, color: "#8fa7cc" }}>
                  Replay mode uses synthetic historical bars and fast-forward playback.
                </div>
              )}
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="title">Persistence & Export</div>
              <div style={{ marginTop: 6, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                <button className="btn" onClick={handleExportJson}>Export JSON</button>
                <button className="btn" onClick={handleExportFillsCsv}>Export Fills CSV</button>
                <button className="btn" onClick={handleExportEquityCsv}>Export Equity CSV</button>
                <button className="btn btn-danger" onClick={() => void handleClearSession()}>Clear Saved Session</button>
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="title">Portfolio</div>
              <div style={{ fontSize: 12, marginTop: 6 }}>Cash: {formatMoney(portfolio.cash)}</div>
              <div style={{ fontSize: 12 }}>Positions: {formatMoney(portfolio.positionsValue)}</div>
              <div style={{ fontSize: 12 }}>Gross Exposure: {formatMoney(grossExposure)} / {formatMoney(portfolioBudgetValue)}</div>
              <div style={{ fontSize: 12, color: totalUnrealized >= 0 ? "#59df8b" : "#ff8787" }}>Unrealized: {formatMoney(totalUnrealized)}</div>
              <div style={{ fontSize: 12, color: todayPnl >= 0 ? "#59df8b" : "#ff8787" }}>Today P&L: {formatMoney(todayPnl)}</div>
              <div style={{ fontSize: 12 }}>Trades Today: {portfolio.dailyTrades}</div>
            </div>

            <div style={{ marginTop: 12, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              <button className="btn" onClick={startBot}>Start</button>
              <button className="btn" onClick={pauseBot}>Pause</button>
              <button className="btn" onClick={stopBot}>Stop</button>
              <button className="btn btn-danger" onClick={() => void killSwitch("Manual kill switch")}>Kill</button>
            </div>

            <div style={{ marginTop: 8, fontSize: 12, color: "#97aace" }}>
              <div>Uptime: {uptimeSec.toFixed(1)}s</div>
              <div>Feed: {dataFeedMode}{usingLiveFeed ? ` (${selectedProvider.label})` : ""}</div>
              <div>Trading Date: {formatDate(currentBar?.ts)}</div>
              <div>Replay Start: {formatDateTime(replayStartedTs)}</div>
              <div>Replay End: {formatDateTime(replayEndedTs)}</div>
              <div>Last Price: {isValidPrice(currentPrice) ? currentPrice.toFixed(2) : "n/a"}</div>
              <div>Cooldown Until: {formatDateTime(riskCooldownUntilTs)}</div>
              {riskMeta ? (
                <div style={{ marginTop: 6 }}>
                  <div>Risk Symbol: {riskMeta.symbol}</div>
                  <div>Sector: {riskMeta.sector}</div>
                  <div>Vol Scale: {toFixedOrDash(riskMeta.volScale, 2)}</div>
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="card" style={{ padding: 10, height: "calc(100vh - 140px)", overflowY: "auto", overflowX: "auto" }}>
          <div style={{ overflowX: "auto" }}>
            <PriceChart
              bars={bars}
              signals={chartSignals}
              forecast={forecast}
              replayIndex={mode === "Backtest" ? null : replayIndex}
              strategy={strategy}
              params={params}
              replayStartTs={replayStartedTs}
              replayEndTs={replayEndedTs}
              currentTradeTs={currentBar?.ts ?? null}
              symbol={symbol}
              botState={botState}
              feedMode={dataFeedMode}
              providerLabel={usingLiveFeed ? selectedProvider.label : "Synthetic Replay"}
              liveConnected={usingLiveFeed ? liveApiStatus.connected : true}
              liveLastUpdateTs={usingLiveFeed ? liveApiStatus.lastUpdateTs : currentBar?.ts ?? null}
              positionShares={selectedSymbolPosition?.shares ?? 0}
              positionUnrealizedPnL={selectedSymbolPosition?.unrealizedPnL ?? 0}
              expanded={isChartExpanded}
            />
          </div>

          <div style={{ marginTop: 10 }}>
            <div style={{ overflowX: "auto" }}>
              <EquityChart equity={chartEquity} expanded={isChartExpanded} />
            </div>
          </div>

          <div style={{ marginTop: 10 }}>
            <div style={{ overflowX: "auto" }}>
              <RsiChart bars={bars} replayIndex={mode === "Backtest" ? null : replayIndex} period={params.rsiPeriod} expanded={isChartExpanded} />
            </div>
          </div>

          <div style={{ marginTop: 10 }}>
            <div style={{ overflowX: "auto" }}>
              <VolumeChart bars={bars} replayIndex={mode === "Backtest" ? null : replayIndex} expanded={isChartExpanded} />
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(4,minmax(0,1fr))", gap: 8, marginTop: 10 }}>
            <div className="metric"><div className="title">Total Return</div><div>{formatPct(metrics.totalReturn || 0)}</div></div>
            <div className="metric"><div className="title">Sharpe</div><div>{(metrics.sharpe || 0).toFixed(2)}</div></div>
            <div className="metric"><div className="title">Sortino</div><div>{(metrics.sortino || 0).toFixed(2)}</div></div>
            <div className="metric"><div className="title">Max DD</div><div>{formatPct(metrics.maxDrawdown || 0)}</div></div>
            <div className="metric"><div className="title">Win Rate</div><div>{formatPct(metrics.winRate || 0)}</div></div>
            <div className="metric"><div className="title">Profit Factor</div><div>{(metrics.profitFactor || 0).toFixed(2)}</div></div>
            <div className="metric"><div className="title">Expectancy</div><div>{formatMoney(metrics.expectancy || 0)}</div></div>
            <div className="metric"><div className="title">Avg Duration</div><div>{(metrics.avgTradeDurationDays || 0).toFixed(1)}d</div></div>
            <div className="metric"><div className="title">Submitted</div><div>{tcaMetrics.submittedOrders}</div></div>
            <div className="metric"><div className="title">Rejected</div><div>{tcaMetrics.rejectedOrders}</div></div>
            <div className="metric"><div className="title">Avg Slippage</div><div>{toFixedOrDash(tcaMetrics.avgSlippageBps, 2)} bps</div></div>
            <div className="metric"><div className="title">Avg Fill Delay</div><div>{Math.round(tcaMetrics.avgFillDelayMs || 0)} ms</div></div>
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="title">Execution Quality by Provider</div>
            <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse", marginTop: 5 }}>
              <thead>
                <tr style={{ color: "#98afd4", textAlign: "left" }}>
                  <th>Provider</th>
                  <th>Submitted</th>
                  <th>Filled</th>
                  <th>Rejected</th>
                  <th>Cancelled</th>
                  <th>Fill Rate</th>
                  <th>Avg Slippage</th>
                  <th>Avg Delay</th>
                  <th>Symbols</th>
                </tr>
              </thead>
              <tbody>
                {providerBreakdown.map((row) => (
                  <tr key={row.provider} style={{ borderTop: "1px solid #1f3148" }}>
                    <td>{row.provider}</td>
                    <td>{row.submitted}</td>
                    <td>{row.filled}</td>
                    <td>{row.rejected}</td>
                    <td>{row.cancelled}</td>
                    <td>{formatPct(row.fillRate)}</td>
                    <td>{toFixedOrDash(row.avgSlippageBps, 2)} bps</td>
                    <td>{Math.round(row.avgFillDelayMs || 0)} ms</td>
                    <td>{row.symbols.join(", ") || "-"}</td>
                  </tr>
                ))}
                {!providerBreakdown.length && (
                  <tr>
                    <td colSpan="9" style={{ color: "#6f88ad", paddingTop: 6 }}>
                      Provider-level execution metrics appear after order activity.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="title">Per-Symbol Bot Status</div>
            <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse", marginTop: 5 }}>
              <thead>
                <tr style={{ color: "#98afd4", textAlign: "left" }}>
                  <th>Symbol</th>
                  <th>Last Action</th>
                  <th>Price</th>
                  <th>Timestamp</th>
                  <th>Reason</th>
                </tr>
              </thead>
              <tbody>
                {activeSymbols.map((sym) => {
                  const state = symbolBotStatus[sym] || null;
                  return (
                    <tr key={sym} style={{ borderTop: "1px solid #1f3148" }}>
                      <td>{sym}</td>
                      <td>{state?.action || "-"}</td>
                      <td>{Number.isFinite(state?.price) ? state.price.toFixed(2) : "-"}</td>
                      <td>{formatDateTime(state?.ts)}</td>
                      <td>{state?.reason || "-"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 10 }}>
            <div className="title">Open Positions</div>
            <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse", marginTop: 5 }}>
              <thead>
                <tr style={{ color: "#98afd4", textAlign: "left" }}>
                  <th>Symbol</th>
                  <th>Qty</th>
                  <th>Avg</th>
                  <th>Mark</th>
                  <th>U-P&L</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.positions.map((p) => (
                  <tr key={p.symbol} style={{ borderTop: "1px solid #1f3148" }}>
                    <td>{p.symbol}</td>
                    <td>{p.shares}</td>
                    <td>{toFixedOrDash(p.avgCost)}</td>
                    <td>{toFixedOrDash(p.mark)}</td>
                    <td style={{ color: p.unrealizedPnL >= 0 ? "#56d987" : "#ff8383" }}>{formatMoney(p.unrealizedPnL)}</td>
                    <td>
                      <button className="btn" style={{ padding: "3px 7px" }} onClick={() => void manualClosePosition(p.symbol, p.shares)}>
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
                  <th>ID</th>
                  <th>Symbol</th>
                  <th>Side</th>
                  <th>Type</th>
                  <th>Qty</th>
                  <th>Limit/Stop</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.openOrders.map((o) => (
                  <tr key={o.id} style={{ borderTop: "1px solid #1f3148" }}>
                    <td>{o.id}</td>
                    <td>{o.symbol}</td>
                    <td>{o.side}</td>
                    <td>{o.type}</td>
                    <td>{o.qty}</td>
                    <td>{Number.isFinite(o.limitPrice) ? o.limitPrice.toFixed(2) : Number.isFinite(o.stopPrice) ? o.stopPrice.toFixed(2) : "-"}</td>
                    <td>
                      <button className="btn" style={{ padding: "3px 7px" }} onClick={() => void cancelPendingOrder(o.id, o.symbol)}>
                        Cancel
                      </button>
                    </td>
                  </tr>
                ))}
                {!portfolio.openOrders.length && (
                  <tr><td colSpan="7" style={{ color: "#6f88ad", paddingTop: 6 }}>No pending orders</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {!isChartExpanded ? (
          <div className="card" style={{ padding: 10, height: "calc(100vh - 140px)", display: "flex", flexDirection: "column" }}>
            <div className="title">Activity Feed</div>
            <div
              ref={activityRef}
              style={{
                marginTop: 6,
                overflow: "auto",
                flex: 1,
                background: "#08121f",
                border: "1px solid #1f3047",
                borderRadius: 8,
                padding: 8,
              }}
            >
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
              <div>Feed mode: {dataFeedMode}</div>
              <div>Execution: {executionMode}</div>
              <div>Multi-symbol: {multiSymbolEnabled ? `ON (${activeSymbols.length})` : "OFF"}</div>
              <div>{usingReplayFeed ? `Replay speed: ${replaySpeed}x` : `Provider: ${selectedProvider.label} (${liveApiStatus.transport})`}</div>
              <div>Next check: {nextCheckSeconds.toFixed(2)}s</div>
              {usingLiveFeed ? <div>Live last update: {formatDateTime(liveApiStatus.lastUpdateTs)}</div> : null}
              <div>Latency: {liveApiStatus.latencyMs == null ? "-" : `${Math.round(liveApiStatus.latencyMs)} ms`}</div>
              <div style={{ marginTop: 6, color: "#ffb8b8" }}>
                Live mode is opt-in only; keep paper mode as default unless explicit broker credentials are provided.
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
