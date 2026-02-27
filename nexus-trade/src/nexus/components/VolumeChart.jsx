import React from "react";
import * as d3 from "d3";
import { formatCompactNumber } from "../utils";

export default function VolumeChart({ bars, replayIndex, expanded = false }) {
  const width = expanded ? 2200 : 1600;
  const height = expanded ? 420 : 300;
  const margin = { top: 20, right: 30, bottom: 48, left: 64 };
  const axisFont = expanded ? 18 : 14;
  const labelFont = expanded ? 20 : 15;
  const titleFont = expanded ? 20 : 14;

  const plottedBars = replayIndex != null ? bars.slice(0, replayIndex + 1) : bars;
  if (!plottedBars.length) return null;

  const x = d3
    .scaleBand()
    .domain(plottedBars.map((b) => b.ts))
    .range([margin.left, width - margin.right])
    .padding(0.1);

  const y = d3
    .scaleLinear()
    .domain([0, d3.max(plottedBars, (d) => d.volume) * 1.1])
    .range([height - margin.bottom, margin.top]);

  const dateScale = d3
    .scaleTime()
    .domain(d3.extent(plottedBars, (d) => new Date(d.ts)))
    .range([margin.left, width - margin.right]);

  const xTicks = dateScale.ticks(8);
  const yTicks = y.ticks(5);

  return (
    <svg
      width="100%"
      viewBox={`0 0 ${width} ${height}`}
      style={{ background: "#0a111a", borderRadius: 10, minWidth: expanded ? `${width}px` : "1200px" }}
    >
      {xTicks.map((tick) => (
        <text key={tick.valueOf()} x={dateScale(tick)} y={height - margin.bottom + 18} fill="#9eb2cf" fontSize={axisFont} textAnchor="middle">
          {d3.timeFormat("%b %d")(tick)}
        </text>
      ))}

      {yTicks.map((tick) => (
        <g key={tick}>
          <line x1={margin.left} x2={width - margin.right} y1={y(tick)} y2={y(tick)} stroke="#1f2c40" />
          <text x={margin.left - 10} y={y(tick) + 4} fill="#9eb2cf" fontSize={axisFont} textAnchor="end">
            {formatCompactNumber(tick)}
          </text>
        </g>
      ))}

      {plottedBars.map((bar) => (
        <rect
          key={bar.ts}
          x={x(bar.ts)}
          y={y(bar.volume)}
          width={Math.max(1, x.bandwidth())}
          height={height - margin.bottom - y(bar.volume)}
          fill={bar.close >= bar.open ? "#2d7f58" : "#8b3e4f"}
          opacity="0.9"
        />
      ))}

      <line x1={margin.left} x2={margin.left} y1={margin.top} y2={height - margin.bottom} stroke="#334763" />
      <line x1={margin.left} x2={width - margin.right} y1={height - margin.bottom} y2={height - margin.bottom} stroke="#334763" />

      <text x={14} y={24} fill="#c1d5f5" fontSize={titleFont} fontWeight="700">Volume</text>
      <text x={width / 2} y={height - 12} fill="#9eb2cf" fontSize={labelFont} textAnchor="middle">Date</text>
      <text
        x={18}
        y={height / 2}
        fill="#9eb2cf"
        fontSize={labelFont}
        textAnchor="middle"
        transform={`rotate(-90 18 ${height / 2})`}
      >
        Shares
      </text>
    </svg>
  );
}
