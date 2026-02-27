"use client";

import { SourceStatus } from "@/lib/types/domain";

export function SourcesPanel({ sources }: { sources: SourceStatus[] }) {
  return (
    <div className="panel">
      <div style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9db5d8", textTransform: "uppercase" }}>
        Sources Used
      </div>
      <table style={{ marginTop: 8 }}>
        <thead>
          <tr>
            <th>Source</th>
            <th>Status</th>
            <th>Message</th>
          </tr>
        </thead>
        <tbody>
          {sources.map((source, idx) => (
            <tr key={`${source.name}-${idx}`}>
              <td>{source.name}</td>
              <td style={{ color: source.ok ? "#47d387" : "#ff7e7e" }}>{source.ok ? "OK" : "Unavailable"}</td>
              <td className="muted">{source.message || "-"}</td>
            </tr>
          ))}
          {!sources.length ? (
            <tr>
              <td colSpan={3} className="muted">No source metadata available.</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
