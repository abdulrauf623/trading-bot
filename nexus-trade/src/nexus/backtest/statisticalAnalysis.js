/**
 * Statistical Analysis Module
 *
 * Analyzes Monte Carlo simulation results to calculate:
 * - Percentile distributions
 * - Value at Risk (VaR) and Conditional VaR (CVaR)
 * - Probability metrics
 * - Confidence intervals
 */

/**
 * Calculate percentile of a sorted array
 *
 * @param {Array} sortedValues - Sorted array of values
 * @param {number} percentile - Percentile (0-1)
 * @returns {number} Percentile value
 */
export function percentile(sortedValues, percentile) {
  if (sortedValues.length === 0) return 0;
  if (percentile <= 0) return sortedValues[0];
  if (percentile >= 1) return sortedValues[sortedValues.length - 1];

  const index = percentile * (sortedValues.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  const weight = index - lower;

  return sortedValues[lower] * (1 - weight) + sortedValues[upper] * weight;
}

/**
 * Calculate mean of an array
 */
function mean(values) {
  if (values.length === 0) return 0;
  return values.reduce((sum, val) => sum + val, 0) / values.length;
}

/**
 * Calculate standard deviation
 */
function std(values) {
  if (values.length === 0) return 0;
  const m = mean(values);
  const variance = values.reduce((sum, val) => sum + Math.pow(val - m, 2), 0) / values.length;
  return Math.sqrt(variance);
}

/**
 * Calculate skewness (3rd moment)
 */
function skewness(values) {
  if (values.length === 0) return 0;
  const m = mean(values);
  const s = std(values);
  if (s === 0) return 0;

  const n = values.length;
  const sumCubed = values.reduce((sum, val) => sum + Math.pow((val - m) / s, 3), 0);

  return sumCubed / n;
}

/**
 * Calculate kurtosis (4th moment)
 */
function kurtosis(values) {
  if (values.length === 0) return 0;
  const m = mean(values);
  const s = std(values);
  if (s === 0) return 0;

  const n = values.length;
  const sumFourth = values.reduce((sum, val) => sum + Math.pow((val - m) / s, 4), 0);

  return (sumFourth / n) - 3; // Excess kurtosis
}

/**
 * Aggregate Monte Carlo results into statistical summary
 *
 * @param {Array} results - Array of simulation results
 * @returns {object} Statistical summary
 */
export function aggregateResults(results) {
  if (!results || results.length === 0) {
    throw new Error('No results to aggregate');
  }

  // Extract metrics
  const totalReturns = results.map(r => r.totalReturn).sort((a, b) => a - b);
  const annualizedReturns = results.map(r => r.annualizedReturn).sort((a, b) => a - b);
  const maxDrawdowns = results.map(r => r.maxDrawdown).sort((a, b) => a - b);
  const sharpes = results.map(r => r.sharpe).filter(s => isFinite(s)).sort((a, b) => a - b);
  const sortinos = results.map(r => r.sortino).filter(s => isFinite(s)).sort((a, b) => a - b);
  const winRates = results.map(r => r.winRate).sort((a, b) => a - b);
  const finalEquities = results.map(r => r.finalEquity).sort((a, b) => a - b);

  // Total return statistics
  const returnStats = {
    p5: percentile(totalReturns, 0.05),
    p10: percentile(totalReturns, 0.10),
    p25: percentile(totalReturns, 0.25),
    median: percentile(totalReturns, 0.50),
    p75: percentile(totalReturns, 0.75),
    p90: percentile(totalReturns, 0.90),
    p95: percentile(totalReturns, 0.95),
    mean: mean(totalReturns),
    std: std(totalReturns),
    min: totalReturns[0],
    max: totalReturns[totalReturns.length - 1],
    skewness: skewness(totalReturns),
    kurtosis: kurtosis(totalReturns),
  };

  // Annualized return statistics
  const annualizedReturnStats = {
    p5: percentile(annualizedReturns, 0.05),
    p25: percentile(annualizedReturns, 0.25),
    median: percentile(annualizedReturns, 0.50),
    p75: percentile(annualizedReturns, 0.75),
    p95: percentile(annualizedReturns, 0.95),
    mean: mean(annualizedReturns),
    std: std(annualizedReturns),
  };

  // Drawdown statistics
  const drawdownStats = {
    p5: percentile(maxDrawdowns, 0.05),
    p25: percentile(maxDrawdowns, 0.25),
    median: percentile(maxDrawdowns, 0.50),
    p75: percentile(maxDrawdowns, 0.75),
    p95: percentile(maxDrawdowns, 0.95),
    mean: mean(maxDrawdowns),
    std: std(maxDrawdowns),
    worst: maxDrawdowns[maxDrawdowns.length - 1],
  };

  // Sharpe ratio statistics
  const sharpeStats = sharpes.length > 0 ? {
    p5: percentile(sharpes, 0.05),
    p25: percentile(sharpes, 0.25),
    median: percentile(sharpes, 0.50),
    p75: percentile(sharpes, 0.75),
    p95: percentile(sharpes, 0.95),
    mean: mean(sharpes),
    std: std(sharpes),
  } : null;

  // Sortino ratio statistics
  const sortinoStats = sortinos.length > 0 ? {
    median: percentile(sortinos, 0.50),
    mean: mean(sortinos),
  } : null;

  // Win rate statistics
  const winRateStats = {
    median: percentile(winRates, 0.50),
    mean: mean(winRates),
  };

  // Risk metrics
  const var95 = percentile(totalReturns, 0.05); // 95% Value at Risk
  const var99 = percentile(totalReturns, 0.01); // 99% Value at Risk

  // Conditional VaR (average of worst 5%)
  const worstReturns = totalReturns.slice(0, Math.ceil(totalReturns.length * 0.05));
  const cvar95 = mean(worstReturns);

  // Probability metrics
  const probWin = results.filter(r => r.totalReturn > 0).length / results.length;
  const probLoss = results.filter(r => r.totalReturn < 0).length / results.length;
  const probLargeLoss = results.filter(r => r.totalReturn < -0.3).length / results.length; // >30% loss
  const probBankrupt = results.filter(r => r.totalReturn < -0.5).length / results.length; // >50% loss

  return {
    numPaths: results.length,
    returnStats,
    annualizedReturnStats,
    drawdownStats,
    sharpeStats,
    sortinoStats,
    winRateStats,
    riskMetrics: {
      var95,
      var99,
      cvar95,
      maxLoss: totalReturns[0],
      maxGain: totalReturns[totalReturns.length - 1],
    },
    probabilities: {
      probWin,
      probLoss,
      probLargeLoss,
      probBankrupt,
    },
  };
}

/**
 * Calculate confidence intervals for a metric
 *
 * @param {Array} sortedValues - Sorted values
 * @param {number} confidence - Confidence level (e.g., 0.95 for 95%)
 * @returns {object} { lower, upper, mean }
 */
export function confidenceInterval(sortedValues, confidence = 0.95) {
  const alpha = (1 - confidence) / 2;
  const lower = percentile(sortedValues, alpha);
  const upper = percentile(sortedValues, 1 - alpha);

  return {
    lower,
    upper,
    mean: mean(sortedValues),
    confidence,
  };
}

/**
 * Calculate percentile bands for equity curves
 *
 * Used for fan chart visualization
 *
 * @param {Array} results - Simulation results with equityCurve
 * @param {Array} percentiles - Percentiles to calculate (e.g., [0.05, 0.25, 0.5, 0.75, 0.95])
 * @returns {object} Map of percentile to equity curve
 */
export function calculateEquityBands(results, percentiles = [0.05, 0.25, 0.5, 0.75, 0.95]) {
  if (results.length === 0) return {};

  const numTimeSteps = results[0].equityCurve.length;
  const bands = {};

  // Initialize bands
  percentiles.forEach(p => {
    bands[`p${Math.round(p * 100)}`] = [];
  });

  // For each time step, calculate percentiles across all paths
  for (let t = 0; t < numTimeSteps; t++) {
    const valuesAtT = results.map(r => r.equityCurve[t]).sort((a, b) => a - b);

    percentiles.forEach(p => {
      const key = `p${Math.round(p * 100)}`;
      bands[key].push(percentile(valuesAtT, p));
    });
  }

  return bands;
}

/**
 * Identify best and worst paths
 *
 * @param {Array} results - Simulation results
 * @param {string} metric - Metric to sort by (default: 'totalReturn')
 * @returns {object} { best, worst }
 */
export function identifyExtremePaths(results, metric = 'totalReturn') {
  const sorted = [...results].sort((a, b) => a[metric] - b[metric]);

  return {
    worst: sorted[0],
    best: sorted[sorted.length - 1],
    median: sorted[Math.floor(sorted.length / 2)],
  };
}

/**
 * Generate summary report text
 *
 * @param {object} stats - Statistics from aggregateResults
 * @returns {string} Human-readable summary
 */
export function generateSummaryReport(stats) {
  const { returnStats, riskMetrics, probabilities, sharpeStats } = stats;

  const lines = [];

  lines.push('=== MONTE CARLO SIMULATION SUMMARY ===');
  lines.push(`Paths simulated: ${stats.numPaths}`);
  lines.push('');

  lines.push('Total Return Distribution:');
  lines.push(`  5th percentile: ${(returnStats.p5 * 100).toFixed(1)}%`);
  lines.push(`  25th percentile: ${(returnStats.p25 * 100).toFixed(1)}%`);
  lines.push(`  Median: ${(returnStats.median * 100).toFixed(1)}%`);
  lines.push(`  75th percentile: ${(returnStats.p75 * 100).toFixed(1)}%`);
  lines.push(`  95th percentile: ${(returnStats.p95 * 100).toFixed(1)}%`);
  lines.push(`  Mean: ${(returnStats.mean * 100).toFixed(1)}%`);
  lines.push(`  Std Dev: ${(returnStats.std * 100).toFixed(1)}%`);
  lines.push('');

  lines.push('Risk Metrics:');
  lines.push(`  VaR (95%): ${(riskMetrics.var95 * 100).toFixed(1)}%`);
  lines.push(`  CVaR (95%): ${(riskMetrics.cvar95 * 100).toFixed(1)}%`);
  lines.push(`  Max Loss: ${(riskMetrics.maxLoss * 100).toFixed(1)}%`);
  lines.push(`  Max Gain: ${(riskMetrics.maxGain * 100).toFixed(1)}%`);
  lines.push('');

  lines.push('Probabilities:');
  lines.push(`  Prob(Profit): ${(probabilities.probWin * 100).toFixed(1)}%`);
  lines.push(`  Prob(Loss): ${(probabilities.probLoss * 100).toFixed(1)}%`);
  lines.push(`  Prob(Loss > 30%): ${(probabilities.probLargeLoss * 100).toFixed(1)}%`);
  lines.push(`  Prob(Loss > 50%): ${(probabilities.probBankrupt * 100).toFixed(1)}%`);
  lines.push('');

  if (sharpeStats) {
    lines.push('Sharpe Ratio Distribution:');
    lines.push(`  Median: ${sharpeStats.median.toFixed(2)}`);
    lines.push(`  Mean: ${sharpeStats.mean.toFixed(2)}`);
    lines.push('');
  }

  return lines.join('\n');
}
