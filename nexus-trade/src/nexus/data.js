import { calcStd } from "./indicators";
import { clamp } from "./utils";

export function generateSyntheticBars({ symbol, days = 600, seed = 42 }) {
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

export function buildMLForecast(bars, horizon = 20) {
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
    level *= 1 + drift * Math.exp(-i / 18);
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
