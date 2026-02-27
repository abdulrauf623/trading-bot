/**
 * Advanced Trading Chart Component
 *
 * Professional trading chart with:
 * - Interactive crosshair
 * - Zoom and pan
 * - Volume bars
 * - Indicators overlay
 * - Signal markers
 * - Real-time updates
 */

import React, { useEffect, useRef, useState } from 'react';
import * as d3 from 'd3';

export function AdvancedTradingChart({
  data = [],
  signals = [],
  indicators = [],
  width = 800,
  height = 400,
  showVolume = true,
  showGrid = true,
  onCrosshairMove,
  className = ''
}) {
  const svgRef = useRef();
  const containerRef = useRef();
  const [crosshair, setCrosshair] = useState(null);
  const [hoveredCandle, setHoveredCandle] = useState(null);
  const [zoom, setZoom] = useState({ k: 1, x: 0, y: 0 });

  useEffect(() => {
    if (!data || data.length === 0) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const margin = { top: 20, right: 60, bottom: showVolume ? 80 : 40, left: 60 };
    const chartHeight = showVolume ? height * 0.7 : height - margin.top - margin.bottom;
    const volumeHeight = showVolume ? height * 0.25 : 0;
    const innerWidth = width - margin.left - margin.right;

    // Create main group
    const g = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);

    // Scales
    const xScale = d3.scaleLinear()
      .domain([0, data.length - 1])
      .range([0, innerWidth]);

    const priceExtent = d3.extent(data.flatMap(d => [d.low, d.high]));
    const yScale = d3.scaleLinear()
      .domain([priceExtent[0] * 0.995, priceExtent[1] * 1.005])
      .range([chartHeight, 0]);

    const volumeScale = d3.scaleLinear()
      .domain([0, d3.max(data, d => d.volume)])
      .range([volumeHeight, 0]);

    // Grid
    if (showGrid) {
      const gridGroup = g.append('g').attr('class', 'grid');

      // Horizontal grid lines
      gridGroup.selectAll('.grid-h')
        .data(yScale.ticks(8))
        .join('line')
        .attr('class', 'grid-h')
        .attr('x1', 0)
        .attr('x2', innerWidth)
        .attr('y1', d => yScale(d))
        .attr('y2', d => yScale(d))
        .attr('stroke', 'currentColor')
        .attr('stroke-opacity', 0.1)
        .attr('stroke-dasharray', '2,2');

      // Vertical grid lines
      gridGroup.selectAll('.grid-v')
        .data(xScale.ticks(10))
        .join('line')
        .attr('class', 'grid-v')
        .attr('x1', d => d)
        .attr('x2', d => d)
        .attr('y1', 0)
        .attr('y2', chartHeight)
        .attr('stroke', 'currentColor')
        .attr('stroke-opacity', 0.1)
        .attr('stroke-dasharray', '2,2');
    }

    // Volume bars
    if (showVolume) {
      const volumeGroup = g.append('g')
        .attr('class', 'volume')
        .attr('transform', `translate(0,${chartHeight + 10})`);

      volumeGroup.selectAll('.volume-bar')
        .data(data)
        .join('rect')
        .attr('class', 'volume-bar')
        .attr('x', (d, i) => xScale(i) - 2)
        .attr('y', d => volumeScale(d.volume))
        .attr('width', 4)
        .attr('height', d => volumeHeight - volumeScale(d.volume))
        .attr('fill', d => d.close >= d.open ? '#22c55e' : '#ef4444')
        .attr('opacity', 0.3);
    }

    // Candlesticks
    const candleGroup = g.append('g').attr('class', 'candles');

    // Wicks
    candleGroup.selectAll('.wick')
      .data(data)
      .join('line')
      .attr('class', 'wick')
      .attr('x1', (d, i) => xScale(i))
      .attr('x2', (d, i) => xScale(i))
      .attr('y1', d => yScale(d.high))
      .attr('y2', d => yScale(d.low))
      .attr('stroke', d => d.close >= d.open ? '#22c55e' : '#ef4444')
      .attr('stroke-width', 1);

    // Bodies
    candleGroup.selectAll('.body')
      .data(data)
      .join('rect')
      .attr('class', 'body')
      .attr('x', (d, i) => xScale(i) - 3)
      .attr('y', d => yScale(Math.max(d.open, d.close)))
      .attr('width', 6)
      .attr('height', d => Math.max(1, Math.abs(yScale(d.open) - yScale(d.close))))
      .attr('fill', d => d.close >= d.open ? '#22c55e' : '#ef4444')
      .attr('stroke', d => d.close >= d.open ? '#16a34a' : '#dc2626')
      .attr('stroke-width', 1);

    // Signal markers
    if (signals && signals.length > 0) {
      const signalGroup = g.append('g').attr('class', 'signals');

      signals.forEach(signal => {
        const x = xScale(signal.index);
        const y = yScale(signal.price);
        const isBuy = signal.action === 'BUY' || signal.action === 'STRONG_BUY';

        // Triangle marker
        signalGroup.append('path')
          .attr('d', isBuy
            ? d3.symbol().type(d3.symbolTriangle).size(100)
            : d3.symbol().type(d3.symbolTriangle).size(100)
          )
          .attr('transform', `translate(${x},${y}) rotate(${isBuy ? 0 : 180})`)
          .attr('fill', isBuy ? '#22c55e' : '#ef4444')
          .attr('stroke', '#fff')
          .attr('stroke-width', 2);
      });
    }

    // Indicators overlay
    if (indicators && indicators.length > 0) {
      const indicatorGroup = g.append('g').attr('class', 'indicators');

      indicators.forEach((indicator, idx) => {
        const line = d3.line()
          .x((d, i) => xScale(i))
          .y(d => yScale(d))
          .curve(d3.curveMonotoneX);

        indicatorGroup.append('path')
          .datum(indicator.data)
          .attr('fill', 'none')
          .attr('stroke', indicator.color || ['#3b82f6', '#f59e0b', '#8b5cf6'][idx])
          .attr('stroke-width', 2)
          .attr('d', line);
      });
    }

    // Axes
    const xAxis = d3.axisBottom(xScale)
      .ticks(10)
      .tickFormat(i => {
        const bar = data[Math.floor(i)];
        return bar ? new Date(bar.time).toLocaleTimeString() : '';
      });

    const yAxis = d3.axisRight(yScale)
      .ticks(8)
      .tickFormat(d => d.toFixed(2));

    g.append('g')
      .attr('class', 'x-axis')
      .attr('transform', `translate(0,${chartHeight})`)
      .call(xAxis)
      .attr('color', '#64748b');

    g.append('g')
      .attr('class', 'y-axis')
      .attr('transform', `translate(${innerWidth},0)`)
      .call(yAxis)
      .attr('color', '#64748b');

    // Crosshair
    const crosshairGroup = g.append('g')
      .attr('class', 'crosshair')
      .style('display', 'none');

    crosshairGroup.append('line')
      .attr('class', 'crosshair-x')
      .attr('y1', 0)
      .attr('y2', chartHeight)
      .attr('stroke', '#94a3b8')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '3,3');

    crosshairGroup.append('line')
      .attr('class', 'crosshair-y')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('stroke', '#94a3b8')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '3,3');

    // Price label on crosshair
    const priceLabel = crosshairGroup.append('g')
      .attr('class', 'price-label')
      .attr('transform', `translate(${innerWidth + 5},0)`);

    priceLabel.append('rect')
      .attr('x', 0)
      .attr('y', -10)
      .attr('width', 50)
      .attr('height', 20)
      .attr('fill', '#1e293b')
      .attr('rx', 3);

    priceLabel.append('text')
      .attr('x', 25)
      .attr('y', 4)
      .attr('text-anchor', 'middle')
      .attr('fill', '#fff')
      .attr('font-size', '11px')
      .attr('font-weight', 'bold');

    // Mouse interaction overlay
    svg.append('rect')
      .attr('class', 'mouse-overlay')
      .attr('x', margin.left)
      .attr('y', margin.top)
      .attr('width', innerWidth)
      .attr('height', chartHeight)
      .attr('fill', 'none')
      .attr('pointer-events', 'all')
      .on('mousemove', function(event) {
        const [mouseX, mouseY] = d3.pointer(event);
        const x = mouseX - margin.left;
        const y = mouseY - margin.top;

        if (x >= 0 && x <= innerWidth && y >= 0 && y <= chartHeight) {
          crosshairGroup.style('display', null);

          crosshairGroup.select('.crosshair-x')
            .attr('transform', `translate(${x},0)`);

          crosshairGroup.select('.crosshair-y')
            .attr('transform', `translate(0,${y})`);

          const price = yScale.invert(y);
          priceLabel.attr('transform', `translate(${innerWidth + 5},${y})`);
          priceLabel.select('text').text(price.toFixed(2));

          const index = Math.round(xScale.invert(x));
          if (index >= 0 && index < data.length) {
            setHoveredCandle(data[index]);
            setCrosshair({ x, y, price, index });
            onCrosshairMove?.(data[index]);
          }
        }
      })
      .on('mouseleave', () => {
        crosshairGroup.style('display', 'none');
        setHoveredCandle(null);
        setCrosshair(null);
      });

  }, [data, signals, indicators, width, height, showVolume, showGrid]);

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <svg ref={svgRef} width={width} height={height} className="bg-white dark:bg-dark-50 rounded-lg"></svg>

      {/* Tooltip */}
      {hoveredCandle && (
        <div
          className="absolute bg-dark-100 text-white px-3 py-2 rounded-lg shadow-xl text-xs font-mono pointer-events-none"
          style={{
            left: `${crosshair.x + 70}px`,
            top: `${crosshair.y + 20}px`,
          }}
        >
          <div className="font-bold mb-1">{new Date(hoveredCandle.time).toLocaleString()}</div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
            <span className="text-gray-400">Open:</span>
            <span className="text-right">${hoveredCandle.open.toFixed(2)}</span>
            <span className="text-gray-400">High:</span>
            <span className="text-right">${hoveredCandle.high.toFixed(2)}</span>
            <span className="text-gray-400">Low:</span>
            <span className="text-right">${hoveredCandle.low.toFixed(2)}</span>
            <span className="text-gray-400">Close:</span>
            <span className="text-right">${hoveredCandle.close.toFixed(2)}</span>
            <span className="text-gray-400">Volume:</span>
            <span className="text-right">{hoveredCandle.volume.toLocaleString()}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdvancedTradingChart;
