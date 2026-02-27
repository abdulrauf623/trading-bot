/**
 * Monte Carlo Statistics Dashboard
 *
 * Displays statistical summary of Monte Carlo simulation results:
 * - Return distribution
 * - Drawdown distribution
 * - Risk metrics (VaR, CVaR)
 * - Probability metrics
 */

import React from 'react';

function StatCard({ title, value, subtitle, color = 'blue' }) {
  const colorClasses = {
    blue: 'bg-blue-50 border-blue-200 text-blue-900',
    green: 'bg-green-50 border-green-200 text-green-900',
    red: 'bg-red-50 border-red-200 text-red-900',
    yellow: 'bg-yellow-50 border-yellow-200 text-yellow-900',
    gray: 'bg-gray-50 border-gray-200 text-gray-900',
  };

  return (
    <div className={`rounded-lg border-2 p-4 ${colorClasses[color]}`}>
      <div className="text-sm font-medium opacity-75">{title}</div>
      <div className="text-2xl font-bold mt-1">{value}</div>
      {subtitle && <div className="text-xs mt-1 opacity-75">{subtitle}</div>}
    </div>
  );
}

function DistributionTable({ title, stats, formatter = (v) => v.toFixed(2) }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <h4 className="font-semibold text-gray-800 mb-3">{title}</h4>
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-200">
            <th className="text-left py-2 text-gray-600">Percentile</th>
            <th className="text-right py-2 text-gray-600">Value</th>
          </tr>
        </thead>
        <tbody>
          {[
            { label: '5th', value: stats.p5 },
            { label: '25th', value: stats.p25 },
            { label: '50th (Median)', value: stats.median },
            { label: '75th', value: stats.p75 },
            { label: '95th', value: stats.p95 },
            { label: 'Mean', value: stats.mean },
            { label: 'Std Dev', value: stats.std },
          ].map((row, i) => (
            <tr key={i} className="border-b border-gray-100">
              <td className="py-2 font-medium">{row.label}</td>
              <td className="py-2 text-right font-mono">{formatter(row.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ProbabilityBars({ probabilities }) {
  const bars = [
    {
      label: 'Profit',
      value: probabilities.probWin,
      color: 'bg-green-500',
      textColor: 'text-green-700',
    },
    {
      label: 'Loss',
      value: probabilities.probLoss,
      color: 'bg-red-500',
      textColor: 'text-red-700',
    },
    {
      label: 'Large Loss (>30%)',
      value: probabilities.probLargeLoss,
      color: 'bg-orange-500',
      textColor: 'text-orange-700',
    },
    {
      label: 'Severe Loss (>50%)',
      value: probabilities.probBankrupt,
      color: 'bg-red-700',
      textColor: 'text-red-900',
    },
  ];

  return (
    <div className="bg-white rounded-lg border border-gray-200 p-4">
      <h4 className="font-semibold text-gray-800 mb-3">Outcome Probabilities</h4>
      <div className="space-y-3">
        {bars.map((bar, i) => (
          <div key={i}>
            <div className="flex justify-between text-sm mb-1">
              <span className={`font-medium ${bar.textColor}`}>{bar.label}</span>
              <span className="font-mono font-semibold">{(bar.value * 100).toFixed(1)}%</span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-3">
              <div
                className={`${bar.color} h-3 rounded-full transition-all duration-500`}
                style={{ width: `${bar.value * 100}%` }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MonteCarloStats({ stats, isLoading }) {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        <span className="ml-4 text-gray-600">Analyzing simulation results...</span>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="text-center py-12 text-gray-500">
        Run a Monte Carlo simulation to see statistics
      </div>
    );
  }

  const { returnStats, drawdownStats, riskMetrics, probabilities, sharpeStats, numPaths } = stats;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-lg p-6">
        <h2 className="text-2xl font-bold mb-2">Monte Carlo Simulation Results</h2>
        <p className="text-blue-100">
          Analysis based on {numPaths.toLocaleString()} simulation paths
        </p>
      </div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard
          title="Median Return"
          value={`${(returnStats.median * 100).toFixed(1)}%`}
          subtitle="50th percentile"
          color="blue"
        />
        <StatCard
          title="Mean Return"
          value={`${(returnStats.mean * 100).toFixed(1)}%`}
          subtitle={`± ${(returnStats.std * 100).toFixed(1)}%`}
          color="blue"
        />
        <StatCard
          title="VaR (95%)"
          value={`${(riskMetrics.var95 * 100).toFixed(1)}%`}
          subtitle="Worst case (95% conf)"
          color="red"
        />
        <StatCard
          title="Best Return"
          value={`${(riskMetrics.maxGain * 100).toFixed(1)}%`}
          subtitle="95th percentile"
          color="green"
        />
      </div>

      {/* Distribution Tables */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <DistributionTable
          title="Total Return Distribution"
          stats={returnStats}
          formatter={(v) => `${(v * 100).toFixed(1)}%`}
        />
        <DistributionTable
          title="Max Drawdown Distribution"
          stats={drawdownStats}
          formatter={(v) => `${(v * 100).toFixed(1)}%`}
        />
      </div>

      {/* Risk Metrics */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <h4 className="font-semibold text-gray-800 mb-3">Risk Metrics</h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <div className="text-sm text-gray-600">VaR (95%)</div>
            <div className="text-xl font-bold text-red-600">
              {(riskMetrics.var95 * 100).toFixed(1)}%
            </div>
          </div>
          <div>
            <div className="text-sm text-gray-600">CVaR (95%)</div>
            <div className="text-xl font-bold text-red-700">
              {(riskMetrics.cvar95 * 100).toFixed(1)}%
            </div>
          </div>
          <div>
            <div className="text-sm text-gray-600">Max Loss</div>
            <div className="text-xl font-bold text-red-800">
              {(riskMetrics.maxLoss * 100).toFixed(1)}%
            </div>
          </div>
          <div>
            <div className="text-sm text-gray-600">Max Gain</div>
            <div className="text-xl font-bold text-green-600">
              {(riskMetrics.maxGain * 100).toFixed(1)}%
            </div>
          </div>
        </div>

        <div className="mt-4 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
          <p className="text-sm text-yellow-800">
            <strong>VaR (Value at Risk):</strong> There's a 5% chance of losing more than{' '}
            {Math.abs(riskMetrics.var95 * 100).toFixed(1)}%
          </p>
          <p className="text-sm text-yellow-800 mt-1">
            <strong>CVaR (Conditional VaR):</strong> If losses exceed VaR, the average loss is{' '}
            {Math.abs(riskMetrics.cvar95 * 100).toFixed(1)}%
          </p>
        </div>
      </div>

      {/* Probabilities */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <ProbabilityBars probabilities={probabilities} />

        {sharpeStats && (
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <h4 className="font-semibold text-gray-800 mb-3">Sharpe Ratio Distribution</h4>
            <div className="space-y-2">
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Median:</span>
                <span className="font-mono font-semibold">{sharpeStats.median.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">Mean:</span>
                <span className="font-mono font-semibold">{sharpeStats.mean.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">25th percentile:</span>
                <span className="font-mono">{sharpeStats.p25.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-sm text-gray-600">75th percentile:</span>
                <span className="font-mono">{sharpeStats.p75.toFixed(2)}</span>
              </div>
            </div>

            <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-800">
                {sharpeStats.median > 1.0
                  ? '✅ Strong risk-adjusted performance (Sharpe > 1.0)'
                  : sharpeStats.median > 0.5
                  ? '⚠️ Moderate risk-adjusted performance'
                  : '❌ Weak risk-adjusted performance'}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Distribution Shape */}
      <div className="bg-white rounded-lg border border-gray-200 p-4">
        <h4 className="font-semibold text-gray-800 mb-3">Distribution Characteristics</h4>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
          <div>
            <div className="text-gray-600">Skewness</div>
            <div className="font-mono font-semibold">{returnStats.skewness.toFixed(2)}</div>
            <div className="text-xs text-gray-500">
              {returnStats.skewness > 0 ? 'Right-skewed' : 'Left-skewed'}
            </div>
          </div>
          <div>
            <div className="text-gray-600">Kurtosis</div>
            <div className="font-mono font-semibold">{returnStats.kurtosis.toFixed(2)}</div>
            <div className="text-xs text-gray-500">
              {returnStats.kurtosis > 0 ? 'Fat tails' : 'Thin tails'}
            </div>
          </div>
          <div>
            <div className="text-gray-600">Range</div>
            <div className="font-mono font-semibold">
              {((returnStats.max - returnStats.min) * 100).toFixed(1)}%
            </div>
            <div className="text-xs text-gray-500">
              {(returnStats.min * 100).toFixed(1)}% to {(returnStats.max * 100).toFixed(1)}%
            </div>
          </div>
          <div>
            <div className="text-gray-600">Confidence</div>
            <div className="font-mono font-semibold">95%</div>
            <div className="text-xs text-gray-500">
              [{(returnStats.p5 * 100).toFixed(1)}%, {(returnStats.p95 * 100).toFixed(1)}%]
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default MonteCarloStats;
