import React, { useState } from "react";
import * as d3 from "d3";
import { calcSMA } from "../indicators";
import { formatDate, formatDateTime } from "../utils";

function markerInRange(ts, minTs, maxTs) {
  return ts && ts >= minTs && ts <= maxTs;
}

export default function PriceChart({
  bars,
  signals,
  forecast,
  replayIndex,
  strategy,
  params,
  replayStartTs,
  replayEndTs,
  currentTradeTs,
  symbol = "TICKER",
  botState = "IDLE",
  feedMode = "Replay",
  providerLabel = "Synthetic",
  liveConnected = false,
  liveLastUpdateTs = null,
  positionShares = 0,
  positionUnrealizedPnL = 0,
  expanded = false,
}) {
  const width = expanded ? 2200 : 1600;
  const height = expanded ? 980 : 700;
  const margin = { top: expanded ? 170 : 130, right: 30, bottom: 56, left: 72 };
  const axisFont = expanded ? 18 : 14;
  const labelFont = expanded ? 20 : 15;
  const titleFont = expanded ? 20 : 14;
  const [hoverTs, setHoverTs] = useState(null);

  const plottedBars = replayIndex != null ? bars.slice(0, replayIndex + 1) : bars;
  if (!plottedBars.length) return null;

  const xMinTs = plottedBars[0].ts;
  const xMaxTs = plottedBars[plottedBars.length - 1].ts;

  const closes = plottedBars.map((b) => b.close);
  const points = plottedBars.map((b) => ({ ts: b.ts, close: b.close }));
  const smaShort = [];
  const smaLong = [];
  for (let i = 0; i < plottedBars.length; i += 1) {
    const c = plottedBars.slice(0, i + 1).map((x) => x.close);
    smaShort.push({ ts: plottedBars[i].ts, value: calcSMA(c, params.smaShort) });
    smaLong.push({ ts: plottedBars[i].ts, value: calcSMA(c, params.smaLong) });
  }

  const x = d3
    .scaleTime()
    .domain(d3.extent(plottedBars, (d) => new Date(d.ts)))
    .range([margin.left, width - margin.right]);

  const yValues = closes.concat((forecast || []).flatMap((f) => [f.upper, f.lower]));
  const y = d3
    .scaleLinear()
    .domain([d3.min(yValues) * 0.96, d3.max(yValues) * 1.04])
    .range([height - margin.bottom, margin.top]);

  const priceLine = d3
    .line()
    .x((d) => x(new Date(d.ts)))
    .y((d) => y(d.close));

  const smaLine = d3
    .line()
    .defined((d) => d.value != null)
    .x((d) => x(new Date(d.ts)))
    .y((d) => y(d.value));

  const forecastArea = d3
    .area()
    .x((d) => x(new Date(d.ts)))
    .y0((d) => y(d.lower))
    .y1((d) => y(d.upper));

  const forecastMid = d3
    .line()
    .x((d) => x(new Date(d.ts)))
    .y((d) => y(d.mid));

  const xTicks = x.ticks(8);
  const yTicks = y.ticks(8);

  const signalSubset = (signals || []).filter((s) => s.ts <= xMaxTs);
  const livePoint = plottedBars[plottedBars.length - 1];
  const liveDot = feedMode === "Live API" && liveConnected ? "#37d67a" : "#ff8a8a";
  const liveText =
    feedMode === "Live API"
      ? `${liveConnected ? "LIVE FEED" : "LIVE FEED DISCONNECTED"}`
      : "REPLAY FEED";

  let hoverPoint = null;
  if (hoverTs) {
    const bisector = d3.bisector((d) => d.ts).center;
    const idx = bisector(plottedBars, hoverTs);
    hoverPoint = plottedBars[Math.max(0, Math.min(idx, plottedBars.length - 1))] ?? null;
  }

  const crossX = hoverPoint ? x(new Date(hoverPoint.ts)) : null;
  const crossY = hoverPoint ? y(hoverPoint.close) : null;

  const onMouseMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const localX = event.clientX - rect.left;
    const scaledX = (localX / rect.width) * width;
    const ts = x.invert(scaledX).getTime();
    setHoverTs(ts);
  };

  const renderMarker = (ts, label, color) => {
    if (!markerInRange(ts, xMinTs, xMaxTs)) return null;
    const markerX = x(new Date(ts));
    return (
      <g key={`${label}-${ts}`}>
        <line
          x1={markerX}
          x2={markerX}
          y1={margin.top}
          y2={height - margin.bottom}
          stroke={color}
          strokeDasharray="5 4"
          opacity="0.9"
        />
        <text x={markerX + 5} y={margin.top + 14} fill={color} fontSize={axisFont} fontWeight="700">
          {label}: {formatDate(ts)}
        </text>
      </g>
    );
  };

  return (
    <svg
      width="100%"
      viewBox={`0 0 ${width} ${height}`}
      style={{
        background: "#0b1018",
        borderRadius: 10,
        minWidth: expanded ? `${width}px` : "1200px",
      }}
    >
      <defs>
        <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8f65ff" stopOpacity="0.30" />
          <stop offset="100%" stopColor="#8f65ff" stopOpacity="0.05" />
        </linearGradient>
      </defs>

      {xTicks.map((tick) => (
        <g key={`x-${tick.valueOf()}`}>
          <line
            x1={x(tick)}
            x2={x(tick)}
            y1={margin.top}
            y2={height - margin.bottom}
            stroke="#1a2638"
            strokeWidth="1"
          />
          <text
            x={x(tick)}
            y={height - margin.bottom + 18}
            fill="#9eb2cf"
            fontSize={axisFont}
            textAnchor="middle"
          >
            {d3.timeFormat("%b %d")(tick)}
          </text>
        </g>
      ))}

      {yTicks.map((tick) => (
        <g key={`y-${tick}`}>
          <line
            x1={margin.left}
            x2={width - margin.right}
            y1={y(tick)}
            y2={y(tick)}
            stroke="#1f2d42"
            strokeWidth="1"
          />
          <text x={margin.left - 10} y={y(tick) + 4} fill="#9eb2cf" fontSize={axisFont} textAnchor="end">
            {tick.toFixed(2)}
          </text>
        </g>
      ))}

      <line x1={margin.left} x2={margin.left} y1={margin.top} y2={height - margin.bottom} stroke="#334763" />
      <line
        x1={margin.left}
        x2={width - margin.right}
        y1={height - margin.bottom}
        y2={height - margin.bottom}
        stroke="#334763"
      />

      {forecast?.length ? <path d={forecastArea(forecast)} fill="url(#cone)" /> : null}
      {forecast?.length ? <path d={forecastMid(forecast)} stroke="#9e7cff" strokeDasharray="4 4" fill="none" strokeWidth="2" /> : null}

      <path d={priceLine(points)} stroke="#27d29f" fill="none" strokeWidth="2.8" />
      <path d={smaLine(smaShort)} stroke="#50b3ff" fill="none" strokeWidth="1.8" />
      <path d={smaLine(smaLong)} stroke="#ffca56" fill="none" strokeWidth="1.8" />

      {signalSubset.map((s) => (
        <g key={`${s.ts}-${s.side}`}>
          <circle cx={x(new Date(s.ts))} cy={y(s.price)} r="4.5" fill={s.side === "BUY" ? "#35e67f" : "#ff6b6b"} />
        </g>
      ))}

      {renderMarker(replayStartTs, "Replay Start", "#6ec7ff")}
      {renderMarker(replayEndTs, "Replay End", "#ff8d8d")}
      {renderMarker(currentTradeTs, "Trade Date", "#ffd479")}

      {crossX != null && crossY != null ? (
        <g>
          <line x1={crossX} x2={crossX} y1={margin.top} y2={height - margin.bottom} stroke="#667f9f" strokeDasharray="3 3" />
          <line x1={margin.left} x2={width - margin.right} y1={crossY} y2={crossY} stroke="#667f9f" strokeDasharray="3 3" />
          <circle cx={crossX} cy={crossY} r="4" fill="#e6f2ff" />
          <rect x={crossX + 10} y={crossY - 72} width="305" height="78" rx="6" fill="#07101d" stroke="#2d4668" />
          <text x={crossX + 18} y={crossY - 56} fill="#85c4ff" fontSize={axisFont} fontWeight="700">
            {symbol}
          </text>
          <text x={crossX + 18} y={crossY - 40} fill="#d5e4ff" fontSize={axisFont}>
            {formatDate(hoverPoint.ts)}
          </text>
          <text x={crossX + 18} y={crossY - 24} fill="#80ffd0" fontSize={axisFont}>
            O:{hoverPoint.open.toFixed(2)} H:{hoverPoint.high.toFixed(2)} L:{hoverPoint.low.toFixed(2)} C:{hoverPoint.close.toFixed(2)}
          </text>
          <text x={crossX + 18} y={crossY - 8} fill="#e8d59d" fontSize={axisFont}>
            Vol: {(hoverPoint.volume || 0).toLocaleString()}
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

      <text x={14} y={24} fill="#c1d5f5" fontSize={titleFont} fontWeight="700">
        {symbol} | {strategy} | Last: {livePoint.close.toFixed(2)} | Range: {formatDate(xMinTs)} - {formatDate(xMaxTs)}
      </text>
      <text x={14} y={48} fill="#9ad7ff" fontSize={axisFont + 1} fontWeight="700">
        Bot: {botState} | Feed: {feedMode} | Provider: {providerLabel}
      </text>
      <circle cx={14} cy={68} r={expanded ? 7 : 5} fill={liveDot} />
      <text x={28} y={72} fill={liveDot} fontSize={axisFont + 1} fontWeight="700">
        {liveText}
      </text>
      <text x={14} y={96} fill="#c7d7ef" fontSize={axisFont}>
        Last Provider Update: {formatDateTime(liveLastUpdateTs)}
      </text>
      <text x={14} y={118} fill="#c7d7ef" fontSize={axisFont}>
        Position: {positionShares} shares | Unrealized P&L: {positionUnrealizedPnL.toFixed(2)}
      </text>
      <text x={width / 2} y={height - 12} fill="#9eb2cf" fontSize={labelFont} textAnchor="middle">
        Date
      </text>
      <text
        x={20}
        y={height / 2}
        fill="#9eb2cf"
        fontSize={labelFont}
        textAnchor="middle"
        transform={`rotate(-90 20 ${height / 2})`}
      >
        Price ($)
      </text>
    </svg>
  );
}
