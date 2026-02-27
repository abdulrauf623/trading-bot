"use client";

import { FeedItem } from "@/lib/types/domain";

function fmtPct(value: number | null): string {
  return value == null ? "-" : `${(value * 100).toFixed(2)}%`;
}

export function FeedTable({
  items,
  onSort,
}: {
  items: FeedItem[];
  onSort: (key: "score" | "m12" | "m6" | "m3") => void;
}) {
  return (
    <div className="panel" style={{ overflowX: "auto" }}>
      <table>
        <thead>
          <tr>
            <th>Ticker</th>
            <th><button className="btn" onClick={() => onSort("score")}>Score</button></th>
            <th><button className="btn" onClick={() => onSort("m3")}>3M</button></th>
            <th><button className="btn" onClick={() => onSort("m6")}>6M</button></th>
            <th><button className="btn" onClick={() => onSort("m12")}>12M</button></th>
            <th>30D Vol</th>
            <th>6M Drawdown</th>
            <th>Avg Vol 30D</th>
            <th>Why in list</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.ticker}>
              <td><a href={`/stocks/${item.ticker}`}>{item.ticker}</a></td>
              <td>{item.score.toFixed(2)}</td>
              <td>{fmtPct(item.returns.m3)}</td>
              <td>{fmtPct(item.returns.m6)}</td>
              <td>{fmtPct(item.returns.m12)}</td>
              <td>{fmtPct(item.realizedVol30d)}</td>
              <td>{fmtPct(item.maxDrawdown6m)}</td>
              <td>{item.avgVolume30d == null ? "-" : Math.round(item.avgVolume30d).toLocaleString()}</td>
              <td className="muted">{item.explanation}</td>
            </tr>
          ))}
          {!items.length ? (
            <tr>
              <td colSpan={9} className="muted">No feed items returned.</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
