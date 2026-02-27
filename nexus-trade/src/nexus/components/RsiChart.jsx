import React, { useState } from "react";
import * as d3 from "d3";
import { buildRsiSeries } from "../indicators";
import { formatDate } from "../utils";

export default function RsiChart({ bars, replayIndex, period = 14, expanded = false }) {
  const width = expanded ? 2200 : 1600;
  const height = expanded ? 420 : 300;
  const margin = { top: 20, right: 30, bottom: 48, left: 64 };
  const axisFont = expanded ? 18 : 14;
  const labelFont = expanded ? 20 : 15;
  const titleFont = expanded ? 20 : 14;
  const [hoverTs, setHoverTs] = useState(null);

  const plottedBars = replayIndex != null ? bars.slice(0, replayIndex + 1) : bars;
  if (!plottedBars.length) return null;

  const rsiSeries = buildRsiSeries(plottedBars, period).filter((p) => p.value != null);
  if (!rsiSeries.length) return null;

  const x = d3
    .scaleTime()
    .domain(d3.extent(plottedBars, (d) => new Date(d.ts)))
    .range([margin.left, width - margin.right]);

  const y = d3.scaleLinear().domain([0, 100]).range([height - margin.bottom, margin.top]);

  const line = d3
    .line()
    .x((d) => x(new Date(d.ts)))
    .y((d) => y(d.value));

  let hoverPoint = null;
  if (hoverTs) {
    const bisector = d3.bisector((d) => d.ts).center;
    const idx = bisector(rsiSeries, hoverTs);
    hoverPoint = rsiSeries[Math.max(0, Math.min(idx, rsiSeries.length - 1))] ?? null;
  }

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
      style={{ background: "#0a111a", borderRadius: 10, minWidth: expanded ? `${width}px` : "1200px" }}
    >
      {[30, 50, 70].map((lvl) => (
        <g key={lvl}>
          <line
            x1={margin.left}
            x2={width - margin.right}
            y1={y(lvl)}
            y2={y(lvl)}
            stroke={lvl === 50 ? "#2e3f57" : "#69495a"}
            strokeDasharray="4 4"
          />
          <text x={margin.left - 8} y={y(lvl) + 4} fill="#95aac8" fontSize={axisFont} textAnchor="end">
            {lvl}
          </text>
        </g>
      ))}

      <path d={line(rsiSeries)} stroke="#f7a35b" fill="none" strokeWidth="2" />

      {hoverPoint ? (
        <g>
          <line x1={x(new Date(hoverPoint.ts))} x2={x(new Date(hoverPoint.ts))} y1={margin.top} y2={height - margin.bottom} stroke="#6b86a7" strokeDasharray="3 3" />
          <circle cx={x(new Date(hoverPoint.ts))} cy={y(hoverPoint.value)} r="4" fill="#ffe4cc" />
          <rect x={x(new Date(hoverPoint.ts)) + 10} y={y(hoverPoint.value) - 34} width="150" height="30" rx="6" fill="#07101d" stroke="#2d4668" />
          <text x={x(new Date(hoverPoint.ts)) + 18} y={y(hoverPoint.value) - 14} fill="#ffd9bf" fontSize={axisFont}>
            {formatDate(hoverPoint.ts)} RSI: {hoverPoint.value.toFixed(1)}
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

      <text x={14} y={24} fill="#c1d5f5" fontSize={titleFont} fontWeight="700">RSI ({period})</text>
      <text x={width / 2} y={height - 12} fill="#9eb2cf" fontSize={labelFont} textAnchor="middle">Date</text>
      <text
        x={18}
        y={height / 2}
        fill="#9eb2cf"
        fontSize={labelFont}
        textAnchor="middle"
        transform={`rotate(-90 18 ${height / 2})`}
      >
        RSI
      </text>
    </svg>
  );
}
