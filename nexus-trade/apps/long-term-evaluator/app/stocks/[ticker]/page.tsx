"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { CoverageChecklist } from "@/app/components/CoverageChecklist";
import { ScoreGauge } from "@/app/components/ScoreGauge";
import { SourcesPanel } from "@/app/components/SourcesPanel";
import { Timeline } from "@/app/components/Timeline";
import { DISCLAIMER_TEXT } from "@/lib/constants";
import { DataCoverage, FilingItem, NewsItem, SourceStatus } from "@/lib/types/domain";

type EvaluatePayload = {
  ticker: string;
  score: {
    totalScore: number;
    recommendation: string;
    blocks: Array<{
      name: string;
      score: number;
      maxScore: number;
      metrics: Array<{
        metric: string;
        value: number | string | null;
        threshold: string;
        weight: number;
        contribution: number;
        rationale: string;
      }>;
    }>;
    positives: string[];
    negatives: string[];
    risks: string[];
    whatWouldChangeMyMind: string[];
  };
  valuationSanityCheck: Record<string, number | null>;
  dataCoverage: DataCoverage;
  filings: FilingItem[];
  news: NewsItem[];
  quote: { price: number; asOf: string } | null;
  profile: { companyName: string | null; cik: string | null };
  partial: boolean;
  sources: SourceStatus[];
};

type Envelope = {
  success: boolean;
  data?: EvaluatePayload;
  disclaimer: string;
  partial: boolean;
  error?: string;
};

function fmtValue(value: number | string | null): string {
  if (value == null) return "unknown";
  if (typeof value === "number") return Number.isFinite(value) ? value.toFixed(4) : "unknown";
  return value;
}

export default function TickerPage() {
  const params = useParams<{ ticker: string }>();
  const ticker = useMemo(() => (params?.ticker || "AAPL").toUpperCase(), [params]);

  const [newsWindow, setNewsWindow] = useState("7d");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<EvaluatePayload | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(`/api/stocks/${ticker}/evaluate?newsWindow=${newsWindow}`, {
        cache: "no-store",
      });

      const json = (await res.json()) as Envelope;
      if (!res.ok || !json.success || !json.data) {
        throw new Error(json.error || "Failed to load evaluation");
      }

      setPayload(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPayload(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [ticker]);

  return (
    <div className="grid">
      <div className="panel" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <div>
          <a href="/">← Back to feed</a>
          <h1 style={{ margin: "8px 0 0 0" }}>{ticker} Long-Term Evaluation</h1>
          <div className="muted">{payload?.profile.companyName || "Company name unavailable"} {payload?.profile.cik ? `| CIK ${payload.profile.cik}` : ""}</div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <select className="select" value={newsWindow} onChange={(e) => setNewsWindow(e.target.value)}>
            <option value="24h">24h</option>
            <option value="7d">7d</option>
            <option value="30d">30d</option>
          </select>
          <button className="btn" onClick={() => void load()}>{loading ? "Loading..." : "Refresh"}</button>
        </div>
      </div>

      {error ? <div className="panel" style={{ color: "#ff7e7e" }}>Error: {error}</div> : null}
      {!payload ? null : (
        <>
          <div className="grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
            <ScoreGauge score={payload.score.totalScore} label={payload.score.recommendation} />
            <div className="panel">
              <div style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9db5d8", textTransform: "uppercase" }}>
                Valuation Sanity Check
              </div>
              <table style={{ marginTop: 8 }}>
                <tbody>
                  {Object.entries(payload.valuationSanityCheck).map(([key, value]) => (
                    <tr key={key}>
                      <td>{key}</td>
                      <td>{value == null ? "unknown" : Number(value).toFixed(4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="muted" style={{ marginTop: 8 }}>
                Latest quote: {payload.quote ? `${payload.quote.price.toFixed(2)} (${new Date(payload.quote.asOf).toLocaleString()})` : "unavailable"}
              </div>
            </div>
          </div>

          <div className="grid" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
            <div className="panel">
              <div style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9db5d8", textTransform: "uppercase" }}>Pros</div>
              <ul>
                {payload.score.positives.map((x, i) => <li key={i}>{x}</li>)}
                {!payload.score.positives.length ? <li className="muted">No strong positive flags.</li> : null}
              </ul>
            </div>
            <div className="panel">
              <div style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9db5d8", textTransform: "uppercase" }}>Cons</div>
              <ul>
                {payload.score.negatives.map((x, i) => <li key={i}>{x}</li>)}
                {!payload.score.negatives.length ? <li className="muted">No major negative flags.</li> : null}
              </ul>
            </div>
            <div className="panel">
              <div style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9db5d8", textTransform: "uppercase" }}>Risks</div>
              <ul>
                {payload.score.risks.map((x, i) => <li key={i}>{x}</li>)}
                {!payload.score.risks.length ? <li className="muted">No explicit risk triggers from current rules.</li> : null}
              </ul>
            </div>
          </div>

          <div className="panel">
            <div style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9db5d8", textTransform: "uppercase" }}>
              Explainable Score Breakdown
            </div>
            {payload.score.blocks.map((block) => (
              <div key={block.name} style={{ marginTop: 10 }}>
                <div style={{ fontWeight: 700 }}>{block.name}: {block.score.toFixed(2)} / {block.maxScore}</div>
                <table style={{ marginTop: 6 }}>
                  <thead>
                    <tr>
                      <th>Metric</th>
                      <th>Value</th>
                      <th>Threshold</th>
                      <th>Weight</th>
                      <th>Contribution</th>
                      <th>Rationale</th>
                    </tr>
                  </thead>
                  <tbody>
                    {block.metrics.map((metric, idx) => (
                      <tr key={`${block.name}-${idx}`}>
                        <td>{metric.metric}</td>
                        <td>{fmtValue(metric.value)}</td>
                        <td>{metric.threshold}</td>
                        <td>{metric.weight.toFixed(2)}</td>
                        <td>{metric.contribution.toFixed(3)}</td>
                        <td className="muted">{metric.rationale}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>

          <Timeline news={payload.news} filings={payload.filings} />
          <CoverageChecklist coverage={payload.dataCoverage} />
          <SourcesPanel sources={payload.sources} />

          <div className="panel" style={{ color: "#f4c7a1", fontSize: 12 }}>
            {DISCLAIMER_TEXT}
          </div>
        </>
      )}
    </div>
  );
}
