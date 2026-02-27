import { calcBollinger, calcMACD, calcRSI, calcSMA, calcStd, calcVWAP } from "./indicators";
import { formatPct } from "./utils";
import { fetchLongTermContext } from "./multiTimeframe/longTermIntegration";
import { combineTimeframes, adjustPositionSize } from "./multiTimeframe/timeframeAggregator";

export function getSignal(strategy, params, bars) {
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

    const conf = Math.max(0.25, Math.min(0.9, 1 - vol * 25 - Math.abs(rsi - 50) / 120));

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

/**
 * Get trading signal with multi-timeframe context
 *
 * Combines short-term technical signals with long-term fundamental analysis.
 * Uses veto logic to avoid bad trades and enhancement logic to boost good trades.
 *
 * @param {string} strategy - Strategy name
 * @param {object} params - Strategy parameters
 * @param {Array} bars - Price/volume bars
 * @param {string} symbol - Stock ticker symbol
 * @param {object} options - Options
 * @param {boolean} options.enableMultiTimeframe - Enable multi-timeframe analysis (default: false)
 * @param {object} options.riskParams - Risk parameters for veto logic
 * @param {boolean} options.useCache - Use cached long-term data (default: true)
 * @returns {Promise<object>} Combined signal with action, reason, confidence
 */
export async function getSignalWithContext(strategy, params, bars, symbol, options = {}) {
  const {
    enableMultiTimeframe = false,
    riskParams = {},
    useCache = true,
  } = options;

  // Get short-term signal
  const shortTermSignal = getSignal(strategy, params, bars);

  // If multi-timeframe disabled, return short-term signal with default confidence
  if (!enableMultiTimeframe) {
    return {
      ...shortTermSignal,
      confidence: 0.7,
      multiTimeframeEnabled: false,
    };
  }

  try {
    // Fetch long-term context
    const longTermContext = await fetchLongTermContext(symbol, { useCache });

    // Combine timeframes
    const combinedSignal = combineTimeframes({
      shortTermSignal,
      longTermContext,
      riskParams,
    });

    return {
      ...combinedSignal,
      multiTimeframeEnabled: true,
      symbol,
      timestamp: new Date().toISOString(),
    };

  } catch (error) {
    console.error('Multi-timeframe analysis failed:', error);

    // Fallback to short-term signal with reduced confidence
    return {
      ...shortTermSignal,
      confidence: 0.6,
      multiTimeframeEnabled: true,
      multiTimeframeError: error.message,
    };
  }
}

/**
 * Calculate adjusted position size based on signal confidence
 *
 * @param {number} baseQuantity - Base quantity from risk engine
 * @param {object} signal - Signal from getSignalWithContext
 * @param {object} options - Scaling options
 * @returns {number} Adjusted quantity
 */
export function getAdjustedQuantity(baseQuantity, signal, options = {}) {
  if (!signal.confidence || signal.confidence === 1.0) {
    return baseQuantity;
  }

  return adjustPositionSize(baseQuantity, signal.confidence, options);
}
