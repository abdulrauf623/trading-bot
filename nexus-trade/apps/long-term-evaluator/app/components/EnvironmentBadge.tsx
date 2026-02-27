"use client";

export function EnvironmentBadge({
  value,
  onChange,
}: {
  value: "Paper" | "Live";
  onChange: (value: "Paper" | "Live") => void;
}) {
  return (
    <div className="panel" style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <strong style={{ fontSize: 12, letterSpacing: "0.08em" }}>Environment</strong>
      <button className="btn" onClick={() => onChange(value === "Paper" ? "Live" : "Paper")}> 
        {value}
      </button>
      <span className="muted" style={{ fontSize: 12 }}>
        Evaluation APIs run in read-only mode in both environments.
      </span>
    </div>
  );
}
