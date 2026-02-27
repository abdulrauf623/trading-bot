"use client";

export function ScoreGauge({ score, label }: { score: number; label: string }) {
  const pct = Math.max(0, Math.min(100, score));
  const color = pct >= 70 ? "#47d387" : pct >= 45 ? "#f1c15f" : "#ff7e7e";

  return (
    <div className="panel">
      <div style={{ fontSize: 12, letterSpacing: "0.08em", color: "#9db5d8", textTransform: "uppercase" }}>
        Long-Term Quality Score
      </div>
      <div style={{ marginTop: 8, fontSize: 34, fontWeight: 700, color }}>{score.toFixed(2)}</div>
      <div style={{ marginTop: 6, background: "#15263a", borderRadius: 999, height: 10, overflow: "hidden" }}>
        <div style={{ width: `${pct}%`, height: "100%", background: color }} />
      </div>
      <div style={{ marginTop: 8, fontWeight: 600 }}>{label}</div>
    </div>
  );
}
