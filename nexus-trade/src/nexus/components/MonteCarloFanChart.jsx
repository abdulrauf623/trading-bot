/**
 * Monte Carlo Fan Chart Component
 *
 * Visualizes equity curve distribution with percentile bands
 * Shows p5, p25, median, p75, p95 with gradient shading
 */

import React, { useEffect, useRef } from 'react';
import * as d3 from 'd3';

export function MonteCarloFanChart({ equityBands, extremePaths, width = 800, height = 400 }) {
  const svgRef = useRef();

  useEffect(() => {
    if (!equityBands || !equityBands.p50) return;

    const svg = d3.select(svgRef.current);
    svg.selectAll('*').remove();

    const margin = { top: 20, right: 30, bottom: 50, left: 60 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    // Prepare data
    const numPoints = equityBands.p50.length;
    const data = [];
    for (let i = 0; i < numPoints; i++) {
      data.push({
        index: i,
        p5: equityBands.p5?.[i],
        p25: equityBands.p25?.[i],
        p50: equityBands.p50?.[i],
        p75: equityBands.p75?.[i],
        p95: equityBands.p95?.[i],
      });
    }

    // Scales
    const xScale = d3
      .scaleLinear()
      .domain([0, numPoints - 1])
      .range([0, innerWidth]);

    const allValues = data.flatMap(d => [d.p5, d.p25, d.p50, d.p75, d.p95]);
    const yScale = d3
      .scaleLinear()
      .domain([d3.min(allValues) * 0.95, d3.max(allValues) * 1.05])
      .range([innerHeight, 0]);

    // Area generators
    const area95_5 = d3
      .area()
      .x(d => xScale(d.index))
      .y0(d => yScale(d.p5))
      .y1(d => yScale(d.p95))
      .curve(d3.curveMonotoneX);

    const area75_25 = d3
      .area()
      .x(d => xScale(d.index))
      .y0(d => yScale(d.p25))
      .y1(d => yScale(d.p75))
      .curve(d3.curveMonotoneX);

    // Line generators
    const line = d3
      .line()
      .x(d => xScale(d.index))
      .y(d => yScale(d.value))
      .curve(d3.curveMonotoneX);

    // Draw 95-5 band (lightest)
    g.append('path')
      .datum(data)
      .attr('fill', 'rgba(59, 130, 246, 0.15)')
      .attr('d', area95_5);

    // Draw 75-25 band (darker)
    g.append('path')
      .datum(data)
      .attr('fill', 'rgba(59, 130, 246, 0.3)')
      .attr('d', area75_25);

    // Draw median line
    g.append('path')
      .datum(data.map((d, i) => ({ index: i, value: d.p50 })))
      .attr('fill', 'none')
      .attr('stroke', 'rgb(37, 99, 235)')
      .attr('stroke-width', 2.5)
      .attr('d', line);

    // Draw extreme paths if provided
    if (extremePaths) {
      // Best path (green)
      if (extremePaths.best?.equityCurve) {
        g.append('path')
          .datum(extremePaths.best.equityCurve.map((value, i) => ({ index: i, value })))
          .attr('fill', 'none')
          .attr('stroke', 'rgb(34, 197, 94)')
          .attr('stroke-width', 1.5)
          .attr('stroke-dasharray', '5,3')
          .attr('d', line);
      }

      // Worst path (red)
      if (extremePaths.worst?.equityCurve) {
        g.append('path')
          .datum(extremePaths.worst.equityCurve.map((value, i) => ({ index: i, value })))
          .attr('fill', 'none')
          .attr('stroke', 'rgb(239, 68, 68)')
          .attr('stroke-width', 1.5)
          .attr('stroke-dasharray', '5,3')
          .attr('d', line);
      }
    }

    // Axes
    const xAxis = d3.axisBottom(xScale).ticks(10);
    const yAxis = d3.axisLeft(yScale).tickFormat(d => `$${d.toLocaleString()}`);

    g.append('g')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis)
      .append('text')
      .attr('x', innerWidth / 2)
      .attr('y', 40)
      .attr('fill', 'black')
      .attr('text-anchor', 'middle')
      .text('Trading Days');

    g.append('g')
      .call(yAxis)
      .append('text')
      .attr('transform', 'rotate(-90)')
      .attr('y', -45)
      .attr('x', -innerHeight / 2)
      .attr('fill', 'black')
      .attr('text-anchor', 'middle')
      .text('Portfolio Value');

    // Legend
    const legend = svg
      .append('g')
      .attr('transform', `translate(${width - 150}, 20)`);

    const legendItems = [
      { label: '95th-5th %ile', color: 'rgba(59, 130, 246, 0.15)' },
      { label: '75th-25th %ile', color: 'rgba(59, 130, 246, 0.3)' },
      { label: 'Median', color: 'rgb(37, 99, 235)', lineWidth: 2.5 },
      { label: 'Best Path', color: 'rgb(34, 197, 94)', dash: true },
      { label: 'Worst Path', color: 'rgb(239, 68, 68)', dash: true },
    ];

    legendItems.forEach((item, i) => {
      const yPos = i * 20;

      if (item.lineWidth) {
        legend
          .append('line')
          .attr('x1', 0)
          .attr('x2', 20)
          .attr('y1', yPos + 5)
          .attr('y2', yPos + 5)
          .attr('stroke', item.color)
          .attr('stroke-width', item.lineWidth);
      } else if (item.dash) {
        legend
          .append('line')
          .attr('x1', 0)
          .attr('x2', 20)
          .attr('y1', yPos + 5)
          .attr('y2', yPos + 5)
          .attr('stroke', item.color)
          .attr('stroke-width', 1.5)
          .attr('stroke-dasharray', '5,3');
      } else {
        legend
          .append('rect')
          .attr('x', 0)
          .attr('y', yPos)
          .attr('width', 20)
          .attr('height', 10)
          .attr('fill', item.color);
      }

      legend
        .append('text')
        .attr('x', 25)
        .attr('y', yPos + 9)
        .attr('font-size', '12px')
        .text(item.label);
    });

  }, [equityBands, extremePaths, width, height]);

  return (
    <div className="bg-white rounded-lg p-4 border border-gray-200">
      <h3 className="text-lg font-semibold mb-4">Equity Curve Distribution</h3>
      <svg ref={svgRef} width={width} height={height}></svg>
    </div>
  );
}

export default MonteCarloFanChart;
