import { NewsWindow } from "@/lib/types/domain";

export function safeNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function parseNewsWindow(input?: string | null): NewsWindow {
  const normalized = (input || "7d").toLowerCase();
  if (normalized === "24h") return "24h";
  if (normalized === "30d") return "30d";
  return "7d";
}

export function toWindowStart(window: NewsWindow): Date {
  const now = Date.now();
  if (window === "24h") return new Date(now - 24 * 60 * 60 * 1000);
  if (window === "30d") return new Date(now - 30 * 24 * 60 * 60 * 1000);
  return new Date(now - 7 * 24 * 60 * 60 * 1000);
}

export function parseLookbackDays(input?: string | null): number {
  const raw = (input || "12m").toLowerCase();
  if (raw.endsWith("m")) {
    const m = Number(raw.slice(0, -1));
    if (Number.isFinite(m) && m > 0) return Math.round(m * 30.4);
  }
  if (raw.endsWith("d")) {
    const d = Number(raw.slice(0, -1));
    if (Number.isFinite(d) && d > 0) return d;
  }
  return 365;
}

export function percentChange(start: number, end: number): number | null {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start === 0) return null;
  return (end - start) / start;
}

export function realizedVolFromCloses(closes: number[], periods = 30): number | null {
  if (closes.length < periods + 1) return null;
  const returns: number[] = [];
  const slice = closes.slice(-(periods + 1));
  for (let i = 1; i < slice.length; i += 1) {
    returns.push(Math.log(slice[i] / slice[i - 1]));
  }
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / returns.length;
  return Math.sqrt(variance) * Math.sqrt(252);
}

export function maxDrawdown(closes: number[]): number | null {
  if (!closes.length) return null;
  let peak = closes[0];
  let maxDd = 0;
  for (const close of closes) {
    peak = Math.max(peak, close);
    if (peak > 0) {
      maxDd = Math.max(maxDd, (peak - close) / peak);
    }
  }
  return maxDd;
}

export function dedupeByUrlAndTitle<T extends { url: string; title: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];

  for (const item of items) {
    const normalizedTitle = item.title.toLowerCase().replace(/\s+/g, " ").trim();
    const key = `${item.url}|${normalizedTitle}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }

  return out;
}
