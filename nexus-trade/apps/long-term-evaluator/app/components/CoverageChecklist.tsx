"use client";

import { DataCoverage } from "@/lib/types/domain";

export function CoverageChecklist({ coverage }: { coverage: DataCoverage }) {
  const entries = Object.entries(coverage || {});

  return (
    <div className="panel">
      <div style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9db5d8", textTransform: "uppercase" }}>
        Data Coverage
      </div>
      <table style={{ marginTop: 8 }}>
        <thead>
          <tr>
            <th>Metric</th>
            <th>Available</th>
            <th>Source</th>
            <th>Note</th>
          </tr>
        </thead>
        <tbody>
          {entries.map(([metric, info]) => (
            <tr key={metric}>
              <td>{metric}</td>
              <td style={{ color: info.available ? "#47d387" : "#ff7e7e" }}>{info.available ? "Yes" : "No"}</td>
              <td>{info.source}</td>
              <td className="muted">{info.note || "-"}</td>
            </tr>
          ))}
          {!entries.length ? (
            <tr>
              <td colSpan={4} className="muted">No coverage metadata available.</td>
            </tr>
          ) : null}
        </tbody>
      </table>
    </div>
  );
}
