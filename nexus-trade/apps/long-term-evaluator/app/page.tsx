"use client";

import { useEffect, useMemo, useState } from "react";
import { EnvironmentBadge } from "@/app/components/EnvironmentBadge";
import { FeedTable } from "@/app/components/FeedTable";
import { DISCLAIMER_TEXT } from "@/lib/constants";
import { FeedItem } from "@/lib/types/domain";

type FeedResponse = {
  success: boolean;
  data?: {
    definition: string;
    items: FeedItem[];
  };
  partial: boolean;
  disclaimer: string;
};

export default function HomePage() {
  const [environment, setEnvironment] = useState<"Paper" | "Live">("Paper");
  const [window, setWindow] = useState("12m");
  const [limit, setLimit] = useState(25);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [definition, setDefinition] = useState("");
  const [items, setItems] = useState<FeedItem[]>([]);
  const [sortKey, setSortKey] = useState<"score" | "m12" | "m6" | "m3">("score");
  const [tickerInput, setTickerInput] = useState("AAPL");

  const sortedItems = useMemo(() => {
    const cloned = [...items];
    cloned.sort((a, b) => {
      if (sortKey === "score") return b.score - a.score;
      if (sortKey === "m12") return (b.returns.m12 || -Infinity) - (a.returns.m12 || -Infinity);
      if (sortKey === "m6") return (b.returns.m6 || -Infinity) - (a.returns.m6 || -Infinity);
      return (b.returns.m3 || -Infinity) - (a.returns.m3 || -Infinity);
    });
    return cloned;
  }, [items, sortKey]);

  const loadFeed = async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/stocks/feed?universe=watchlist&lookback=${window}&limit=${limit}`, {
        cache: "no-store",
      });
      const json = (await res.json()) as FeedResponse;
      if (!res.ok || !json.success || !json.data) {
        throw new Error((json as { error?: string }).error || "Unable to load feed");
      }

      setDefinition(json.data.definition);
      setItems(json.data.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadFeed();
  }, []);

  return (
    <div className="grid">
      <div className="panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <h1 style={{ margin: 0 }}>Long-Term Stock Evaluator</h1>
          <div className="muted">Real-time / near-real-time well-performing stocks + explainable long-term evaluation.</div>
        </div>
      </div>

      <EnvironmentBadge value={environment} onChange={setEnvironment} />

      <div className="panel grid" style={{ gridTemplateColumns: "2fr 1fr 1fr auto auto", alignItems: "end" }}>
        <div>
          <label style={{ fontSize: 12 }}>Open Ticker Evaluation</label>
          <input className="input" value={tickerInput} onChange={(e) => setTickerInput(e.target.value.toUpperCase())} />
        </div>
        <div>
          <label style={{ fontSize: 12 }}>Lookback</label>
          <select className="select" value={window} onChange={(e) => setWindow(e.target.value)}>
            <option value="6m">6m</option>
            <option value="12m">12m</option>
            <option value="18m">18m</option>
          </select>
        </div>
        <div>
          <label style={{ fontSize: 12 }}>Limit</label>
          <input className="input" type="number" min={5} max={100} value={limit} onChange={(e) => setLimit(Number(e.target.value) || 25)} />
        </div>
        <button className="btn" onClick={() => void loadFeed()}>{loading ? "Loading..." : "Refresh feed"}</button>
        <a className="btn" href={`/stocks/${tickerInput || "AAPL"}`}>Evaluate ticker</a>
      </div>

      <div className="panel">
        <div style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9db5d8", textTransform: "uppercase" }}>Well-Performing Definition</div>
        <div className="muted" style={{ marginTop: 6 }}>{definition || "Loading definition..."}</div>
      </div>

      {error ? <div className="panel" style={{ color: "#ff7e7e" }}>Error: {error}</div> : null}

      <FeedTable items={sortedItems} onSort={setSortKey} />

      <div className="panel" style={{ color: "#f4c7a1", fontSize: 12 }}>{DISCLAIMER_TEXT}</div>
    </div>
  );
}
