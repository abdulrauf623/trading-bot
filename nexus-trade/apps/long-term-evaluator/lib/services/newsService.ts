import { fetchAlpacaNews } from "@/lib/adapters/alpacaMarketAdapter";
import { fetchRssNews } from "@/lib/adapters/rssNewsAdapter";
import { getNews, upsertNews } from "@/lib/cache/cacheService";
import { rankSignificantNews } from "@/lib/news/significance";
import { DailyBar, NewsItem, SourceStatus } from "@/lib/types/domain";
import { dedupeByUrlAndTitle } from "@/lib/utils";

function tagsFromText(title: string, summary?: string): string[] {
  const text = `${title} ${summary || ""}`.toLowerCase();
  const tags = new Set<string>();

  if (/earnings|eps|quarter/.test(text)) tags.add("earnings");
  if (/guidance|outlook|forecast/.test(text)) tags.add("guidance");
  if (/sec|regulator|investigation|compliance/.test(text)) tags.add("regulatory");
  if (/lawsuit|litigation|settlement/.test(text)) tags.add("lawsuit");
  if (/partnership|collaboration|agreement/.test(text)) tags.add("partnership");
  if (/acquisition|merger|buyout/.test(text)) tags.add("acquisition");
  if (/product|launch|release|platform/.test(text)) tags.add("product");
  if (/rates|inflation|fed|macro|recession/.test(text)) tags.add("macro");

  return Array.from(tags);
}

export async function getNewsForTicker(
  ticker: string,
  fromDate: Date,
  bars: DailyBar[]
): Promise<{ items: NewsItem[]; sources: SourceStatus[]; partial: boolean }> {
  const sources: SourceStatus[] = [];
  const collected: NewsItem[] = [];
  let partial = false;

  try {
    const rss = await fetchRssNews(ticker, fromDate);
    collected.push(...rss);
    sources.push({ name: "Google News RSS", ok: true });
  } catch (error) {
    partial = true;
    sources.push({
      name: "Google News RSS",
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }

  try {
    const alpacaNews = await fetchAlpacaNews(ticker, fromDate, new Date());
    if (alpacaNews?.length) {
      collected.push(
        ...alpacaNews.map((item) => ({
          ticker,
          title: item.headline,
          source: "Alpaca News",
          publishedAt: new Date(item.created_at).toISOString(),
          url: item.url,
          summary: item.summary,
          tags: tagsFromText(item.headline, item.summary),
          significanceScore: 0,
          raw: item as unknown as Record<string, unknown>,
        }))
      );
      sources.push({ name: "Alpaca News", ok: true });
    } else {
      sources.push({ name: "Alpaca News", ok: false, message: "No items returned or source disabled." });
    }
  } catch (error) {
    partial = true;
    sources.push({
      name: "Alpaca News",
      ok: false,
      message: error instanceof Error ? error.message : String(error),
    });
  }

  if (!collected.length) {
    const cached = await getNews(ticker, fromDate);
    if (cached.length) {
      sources.push({ name: "News cache", ok: true, message: "Using cached news due to source unavailability." });
      return {
        items: rankSignificantNews(cached, bars).slice(0, 50),
        sources,
        partial: true,
      };
    }

    return {
      items: [],
      sources,
      partial: true,
    };
  }

  const deduped = dedupeByUrlAndTitle(collected).filter((item) => new Date(item.publishedAt) >= fromDate);
  const ranked = rankSignificantNews(deduped, bars);

  await upsertNews(ticker, ranked);

  return {
    items: ranked,
    sources,
    partial,
  };
}
