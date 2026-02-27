"use client";

import { FilingItem, NewsItem } from "@/lib/types/domain";

type TimelineItem = {
  type: "filing" | "news";
  ts: string;
  title: string;
  source: string;
  url: string;
  tags?: string[];
  subtitle?: string;
};

function toTimeline(news: NewsItem[], filings: FilingItem[]): TimelineItem[] {
  const newsItems: TimelineItem[] = news.map((item) => ({
    type: "news",
    ts: item.publishedAt,
    title: item.title,
    source: item.source,
    url: item.url,
    tags: item.tags,
    subtitle: item.summary,
  }));

  const filingItems: TimelineItem[] = filings.map((item) => ({
    type: "filing",
    ts: item.filedAt,
    title: `${item.formType}${item.title ? ` — ${item.title}` : ""}`,
    source: item.source,
    url: item.url,
  }));

  return [...newsItems, ...filingItems].sort(
    (a, b) => new Date(b.ts).getTime() - new Date(a.ts).getTime()
  );
}

export function Timeline({ news, filings }: { news: NewsItem[]; filings: FilingItem[] }) {
  const items = toTimeline(news, filings);

  return (
    <div className="panel">
      <div style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9db5d8", textTransform: "uppercase" }}>
        Latest News & Filings
      </div>
      <div className="grid" style={{ marginTop: 10 }}>
        {items.map((item, idx) => (
          <div key={`${item.type}-${idx}`} style={{ borderTop: "1px solid #1f3047", paddingTop: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span
                style={{
                  fontSize: 10,
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  color: item.type === "filing" ? "#8cc6ff" : "#f1c15f",
                }}
              >
                {item.type}
              </span>
              <span className="muted" style={{ fontSize: 12 }}>{new Date(item.ts).toLocaleString()}</span>
            </div>
            <a href={item.url} target="_blank" rel="noreferrer" style={{ fontWeight: 600 }}>{item.title}</a>
            <div className="muted" style={{ fontSize: 12 }}>{item.source}</div>
            {item.subtitle ? <div style={{ fontSize: 13, marginTop: 4 }}>{item.subtitle}</div> : null}
            {item.tags?.length ? (
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                Tags: {item.tags.join(", ")}
              </div>
            ) : null}
          </div>
        ))}
        {!items.length ? <div className="muted">No events in selected window.</div> : null}
      </div>
    </div>
  );
}
