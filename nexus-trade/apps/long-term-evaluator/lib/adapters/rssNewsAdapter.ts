import Parser from "rss-parser";
import { NewsItem } from "@/lib/types/domain";
import { serverEnv } from "@/lib/env/server";

const parser = new Parser();

function classifyTags(title: string, summary?: string): string[] {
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

export async function fetchRssNews(ticker: string, fromDate: Date): Promise<NewsItem[]> {
  if (!serverEnv.RSS_ENABLED) return [];

  const query = encodeURIComponent(`${ticker} stock`);
  const url = `https://news.google.com/rss/search?q=${query}&hl=en-US&gl=US&ceid=US:en`;
  const feed = await parser.parseURL(url);

  return (feed.items || [])
    .map((item) => {
      const publishedAt = item.isoDate || item.pubDate || new Date().toISOString();
      const title = item.title || `${ticker} news item`;
      const summary = item.contentSnippet || undefined;
      const tags = classifyTags(title, summary);

      return {
        ticker,
        title,
        source: "Google News RSS",
        publishedAt: new Date(publishedAt).toISOString(),
        url: item.link || "",
        summary,
        tags,
        significanceScore: 0,
        raw: {
          creator: item.creator,
          guid: item.guid,
        },
      } as NewsItem;
    })
    .filter((item) => item.url)
    .filter((item) => new Date(item.publishedAt) >= fromDate)
    .slice(0, 50);
}
