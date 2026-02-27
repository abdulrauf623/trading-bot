import React, { useState } from "react";
import * as d3 from "d3";
import { formatDate, formatMoney } from "../utils";

export default function EquityChart({ equity, expanded = false }) {
  const width = expanded ? 2200 : 1600;
  const height = expanded ? 520 : 360;
  const margin = { top: 22, right: 30, bottom: 52, left: 72 };
  const axisFont = expanded ? 18 : 14;
  const labelFont = expanded ? 20 : 15;
  const titleFont = expanded ? 20 : 14;
  const [hoverTs, setHoverTs] = useState(null);

  if (!equity || equity.length < 3) return null;

  const x = d3
    .scaleTime()
    .domain(d3.extent(equity, (d) => new Date(d.ts)))
    .range([margin.left, width - margin.right]);

  const y = d3
    .scaleLinear()
    .domain([d3.min(equity, (d) => d.value) * 0.98, d3.max(equity, (d) => d.value) * 1.02])
    .range([height - margin.bottom, margin.top]);

  const line = d3
    .line()
    .x((d) => x(new Date(d.ts)))
    .y((d) => y(d.value));

  const xTicks = x.ticks(8);
  const yTicks = y.ticks(6);

  let hoverPoint = null;
  if (hoverTs) {
    const bisector = d3.bisector((d) => d.ts).center;
    const idx = bisector(equity, hoverTs);
    hoverPoint = equity[Math.max(0, Math.min(idx, equity.length - 1))] ?? null;
  }

  const crossX = hoverPoint ? x(new Date(hoverPoint.ts)) : null;
  const crossY = hoverPoint ? y(hoverPoint.value) : null;

  const onMouseMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const scaledX = (localX / rect.width) * width;
    setHoverTs(x.invert(scaledX).getTime());
  };

  return (
    <svg
      width="100%"
      viewBox={`0 0 ${width} ${height}`}
      style={{ background: "#0a0f17", borderRadius: 10, minWidth: expanded ? `${width}px` : "1200px" }}
    >
      {xTicks.map((tick) => (
        <g key={`xe-${tick.valueOf()}`}>
          <line x1={x(tick)} x2={x(tick)} y1={margin.top} y2={height - margin.bottom} stroke="#172638" />
          <text x={x(tick)} y={height - margin.bottom + 18} fill="#9eb2cf" fontSize={axisFont} textAnchor="middle">
            {d3.timeFormat("%b %d")(tick)}
          </text>
        </g>
      ))}

      {yTicks.map((tick) => (
        <g key={`ye-${tick}`}>
          <line x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} stroke="#1f2c40" />
          <text x={margin.left - 10} y={y(tick) + 4} fill="#9eb2cf" fontSize={axisFont} textAnchor="end">
            {formatMoney(tick)}
          </text>
        </g>
      ))}

      <path d={line(equity)} stroke="#4da3ff" fill="none" strokeWidth="2.4" />

      <line x1={margin.left} x2={margin.left} y1={margin.top} y2={height - margin.bottom} stroke="#334763" />
      <line x1={margin.left} x2={width - margin.right} y1={height - margin.bottom} y2={height - margin.bottom} stroke="#334763" />

      {crossX != null && crossY != null ? (
        <g>
          <line x1={crossX} x2={crossX} y1={margin.top} y2={height - margin.bottom} stroke="#6b86a7" strokeDasharray="3 3" />
          <line x1={margin.left} x2={width - margin.right} y1={crossY} y2={crossY} stroke="#6b86a7" strokeDasharray="3 3" />
          <circle cx={crossX} cy={crossY} r="4" fill="#e5f0ff" />
          <rect x={crossX + 10} y={crossY - 44} width="180" height="38" rx="6" fill="#07101d" stroke="#2d4668" />
          <text x={crossX + 18} y={crossY - 28} fill="#d5e4ff" fontSize={axisFont}>
            {formatDate(hoverPoint.ts)}
          </text>
          <text x={crossX + 18} y={crossY - 14} fill="#86beff" fontSize={axisFont}>
            Equity: {formatMoney(hoverPoint.value)}
          </text>
        </g>
      ) : null}

      <rect
        x={margin.left}
        y={margin.top}
        width={width - margin.left - margin.right}
        height={height - margin.top - margin.bottom}
        fill="transparent"
        onMouseMove={onMouseMove}
        onMouseLeave={() => setHoverTs(null)}
      />

      <text x={14} y={24} fill="#c1d5f5" fontSize={titleFont} fontWeight="700">Portfolio Equity Curve</text>
      <text x={width / 2} y={height - 12} fill="#9eb2cf" fontSize={labelFont} textAnchor="middle">Date</text>
      <text
        x={20}
        y={height / 2}
        fill="#9eb2cf"
        fontSize={labelFont}
        textAnchor="middle"
        transform={`rotate(-90 20 ${height / 2})`}
      >
        Equity ($)
      </text>
    </svg>
  );
}
