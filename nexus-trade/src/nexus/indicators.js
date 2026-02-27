export function calcSMA(values, period) {
  if (values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

export function calcEMA(values, period, prevEma = null) {
  if (values.length === 0) return null;
  const k = 2 / (period + 1);
  if (prevEma == null) return calcSMA(values, Math.min(period, values.length));
  return values[values.length - 1] * k + prevEma * (1 - k);
}

export function calcRSI(closes, period) {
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

export function calcStd(values) {
  if (!values.length) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const varSum = values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(varSum);
}

export function calcMACD(closes, fast, slow, signalPeriod) {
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

export function calcBollinger(closes, period, stdDev) {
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

export function calcVWAP(bars) {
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

export function buildRsiSeries(bars, period) {
  const closes = bars.map((b) => b.close);
  return bars.map((bar, idx) => {
    const rsi = calcRSI(closes.slice(0, idx + 1), period);
    return { ts: bar.ts, value: rsi };
  });
}
