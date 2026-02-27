import { FeedItem } from "@/lib/types/domain";
import { clamp, maxDrawdown, percentChange, realizedVolFromCloses } from "@/lib/utils";
import { DailyBar } from "@/lib/types/domain";

function fromLookback(closes: number[], days: number): number | null {
  if (closes.length <= days) return null;
  const end = closes[closes.length - 1];
  const start = closes[Math.max(0, closes.length - 1 - days)];
  return percentChange(start, end);
}

function avgVolume(bars: DailyBar[], days: number): number | null {
  if (bars.length < days) return null;
  const slice = bars.slice(-days);
  const total = slice.reduce((sum, bar) => sum + bar.v, 0);
  return total / slice.length;
}

export function scoreWellPerformingStock(ticker: string, bars: DailyBar[]): FeedItem {
  const closes = bars.map((bar) => bar.c);
  const m3 = fromLookback(closes, 63);
  const m6 = fromLookback(closes, 126);
  const m12 = fromLookback(closes, 252);
  const vol = realizedVolFromCloses(closes, 30);
  const dd6m = maxDrawdown(closes.slice(-126));
  const avgVol30d = avgVolume(bars, 30);

  const momentumRaw = [m3, m6, m12].filter((x): x is number => x != null);
  const momentumAvg = momentumRaw.length
    ? momentumRaw.reduce((a, b) => a + b, 0) / momentumRaw.length
    : null;

  const momentumNorm = momentumAvg == null ? 0.5 : clamp((momentumAvg + 0.2) / 0.6, 0, 1);
  const volatilityNorm = vol == null ? 0.5 : clamp((0.45 - vol) / 0.35, 0, 1);
  const liquidityNorm = avgVol30d == null ? 0.2 : clamp(avgVol30d / 5_000_000, 0, 1);
  const drawdownNorm = dd6m == null ? 0.5 : clamp((0.4 - dd6m) / 0.35, 0, 1);

  const score =
    100 *
    (0.55 * momentumNorm +
      0.2 * volatilityNorm +
      0.15 * liquidityNorm +
      0.1 * drawdownNorm);

  const explanation =
    `Momentum ${momentumAvg == null ? "n/a" : `${(momentumAvg * 100).toFixed(1)}% avg`} ` +
    `| Vol ${vol == null ? "n/a" : `${(vol * 100).toFixed(1)}%`} ` +
    `| Drawdown ${dd6m == null ? "n/a" : `${(dd6m * 100).toFixed(1)}%`} ` +
    `| AvgVol ${avgVol30d == null ? "n/a" : `${Math.round(avgVol30d).toLocaleString()}`}`;

  return {
    ticker,
    score: Number(score.toFixed(2)),
    returns: { m3, m6, m12 },
    realizedVol30d: vol,
    maxDrawdown6m: dd6m,
    avgVolume30d: avgVol30d,
    explanation,
  };
}
