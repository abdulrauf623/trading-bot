import { DailyBar, NewsItem } from "@/lib/types/domain";

const SOURCE_WEIGHT: Record<string, number> = {
  "SEC": 1,
  "Alpaca News": 0.85,
  "Google News RSS": 0.65,
};

const KEYWORD_BOOSTS: Array<{ tag: string; score: number }> = [
  { tag: "earnings", score: 0.2 },
  { tag: "guidance", score: 0.2 },
  { tag: "regulatory", score: 0.25 },
  { tag: "lawsuit", score: 0.25 },
  { tag: "acquisition", score: 0.15 },
  { tag: "partnership", score: 0.1 },
  { tag: "macro", score: 0.08 },
];

function dateKey(value: string): string {
  return new Date(value).toISOString().slice(0, 10);
}

function buildDailyMoveMap(bars: DailyBar[]): Record<string, number> {
  const map: Record<string, number> = {};
  for (let i = 1; i < bars.length; i += 1) {
    const prev = bars[i - 1].c;
    const curr = bars[i].c;
    if (!Number.isFinite(prev) || !Number.isFinite(curr) || prev === 0) continue;
    map[dateKey(bars[i].t)] = Math.abs((curr - prev) / prev);
  }
  return map;
}

export function rankSignificantNews(items: NewsItem[], bars: DailyBar[]): NewsItem[] {
  const now = Date.now();
  const moveMap = buildDailyMoveMap(bars);

  return items
    .map((item) => {
      const ageHours = Math.max(1, (now - new Date(item.publishedAt).getTime()) / (1000 * 60 * 60));
      const recency = Math.max(0, 1 - ageHours / (24 * 10));
      const sourceWeight = SOURCE_WEIGHT[item.source] ?? 0.5;
      const keyword = item.tags.reduce((acc, tag) => {
        const found = KEYWORD_BOOSTS.find((x) => x.tag === tag);
        return acc + (found?.score || 0);
      }, 0);

      const dayMove = moveMap[dateKey(item.publishedAt)] || 0;
      const marketReaction = dayMove > 0.03 ? 0.2 : dayMove > 0.015 ? 0.1 : 0;

      const significanceScore = Number((0.45 * recency + 0.25 * sourceWeight + 0.2 * keyword + 0.1 * marketReaction).toFixed(4));
      return {
        ...item,
        significanceScore,
      };
    })
    .sort((a, b) => b.significanceScore - a.significanceScore);
}
