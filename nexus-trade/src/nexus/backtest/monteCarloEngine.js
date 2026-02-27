/**
 * Monte Carlo Simulation Engine
 *
 * Generates multiple simulation paths using bootstrap resampling
 * to quantify strategy robustness and calculate risk metrics.
 */

import { runBacktest } from './backtest';

/**
 * Seeded random number generator (for reproducibility)
 */
class SeededRandom {
  constructor(seed) {
    this.seed = seed % 2147483647;
    if (this.seed <= 0) this.seed += 2147483646;
  }

  next() {
    this.seed = (this.seed * 16807) % 2147483647;
    return (this.seed - 1) / 2147483646;
  }
}

/**
 * Extract returns from price bars
 *
 * @param {Array} bars - Price bars with close prices
 * @returns {Array} Log returns
 */
export function extractReturns(bars) {
  const returns = [];

  for (let i = 1; i < bars.length; i++) {
    const logReturn = Math.log(bars[i].close / bars[i - 1].close);
    returns.push(logReturn);
  }

  return returns;
}

/**
 * Reconstruct price path from returns
 *
 * @param {Array} returns - Log returns
 * @param {number} startPrice - Starting price
 * @returns {Array} Array of prices
 */
function reconstructPricePath(returns, startPrice) {
  const prices = [startPrice];

  for (let i = 0; i < returns.length; i++) {
    const price = prices[prices.length - 1] * Math.exp(returns[i]);
    prices.push(price);
  }

  return prices;
}

/**
 * Generate bootstrap path by resampling returns
 *
 * @param {Array} baseReturns - Historical returns to sample from
 * @param {number} numDays - Length of simulated path
 * @param {number} seed - Random seed for reproducibility
 * @param {object} options - Options
 * @returns {Array} Array of returns
 */
export function generateBootstrapPath(baseReturns, numDays, seed, options = {}) {
  const {
    blockSize = 1, // Block bootstrap size (1 = iid resampling)
  } = options;

  const rng = new SeededRandom(seed);
  const bootstrapped = [];

  while (bootstrapped.length < numDays) {
    // Random start index
    const startIdx = Math.floor(rng.next() * (baseReturns.length - blockSize + 1));

    // Sample block of returns
    for (let i = 0; i < blockSize && bootstrapped.length < numDays; i++) {
      bootstrapped.push(baseReturns[startIdx + i]);
    }
  }

  return bootstrapped;
}

/**
 * Generate synthetic bars from bootstrap returns
 *
 * @param {Array} templateBars - Original bars for structure
 * @param {Array} bootstrapReturns - Bootstrap returns
 * @param {number} startPrice - Starting price
 * @returns {Array} Synthetic bars
 */
function generateSyntheticBars(templateBars, bootstrapReturns, startPrice) {
  const prices = reconstructPricePath(bootstrapReturns, startPrice);
  const syntheticBars = [];

  for (let i = 0; i < Math.min(templateBars.length, prices.length); i++) {
    const template = templateBars[i];
    const price = prices[i];

    // Scale OHLC proportionally
    const scale = price / template.close;

    syntheticBars.push({
      time: template.time,
      open: template.open * scale,
      high: template.high * scale,
      low: template.low * scale,
      close: price,
      volume: template.volume, // Keep original volume
    });
  }

  return syntheticBars;
}

/**
 * Run single Monte Carlo simulation path
 *
 * @param {object} params - Parameters
 * @returns {object} Backtest result with path metadata
 */
function runSinglePath({
  bars,
  symbol,
  strategy,
  params,
  initialCapital,
  pathNum,
  seed,
  baseReturns,
}) {
  // Generate bootstrap path
  const bootstrapReturns = generateBootstrapPath(baseReturns, bars.length - 1, seed);

  // Create synthetic bars
  const syntheticBars = generateSyntheticBars(bars, bootstrapReturns, bars[0].close);

  // Run backtest on synthetic path
  const backtest = runBacktest({
    bars: syntheticBars,
    symbol,
    strategy,
    params,
    initialCapital,
  });

  // Extract key metrics
  return {
    pathNum,
    seed,
    totalReturn: backtest.metrics.totalReturn,
    annualizedReturn: backtest.metrics.annualizedReturn,
    maxDrawdown: backtest.metrics.maxDrawdown,
    sharpe: backtest.metrics.sharpe,
    sortino: backtest.metrics.sortino,
    winRate: backtest.metrics.winRate,
    totalTrades: backtest.metrics.totalTrades,
    finalEquity: backtest.metrics.finalEquity,
    equityCurve: backtest.equity.map(e => e.value),
  };
}

/**
 * Run Monte Carlo simulation with multiple paths
 *
 * @param {object} params - Parameters
 * @param {Array} params.bars - Historical price bars
 * @param {string} params.symbol - Stock symbol
 * @param {string} params.strategy - Strategy name
 * @param {object} params.params - Strategy parameters
 * @param {number} params.initialCapital - Starting capital
 * @param {number} params.numPaths - Number of simulation paths (default: 1000)
 * @param {number} params.startSeed - Starting random seed (default: 42)
 * @param {boolean} params.useWorkers - Use Web Workers for parallelization (default: false)
 * @param {function} params.onProgress - Progress callback (pathNum, totalPaths)
 * @returns {Promise<Array>} Array of simulation results
 */
export async function runMonteCarloSimulation({
  bars,
  symbol,
  strategy,
  params,
  initialCapital,
  numPaths = 1000,
  startSeed = 42,
  useWorkers = false,
  onProgress = null,
}) {
  // Validate inputs
  if (!bars || bars.length < 60) {
    throw new Error('Insufficient historical data for Monte Carlo simulation');
  }

  if (numPaths < 10) {
    throw new Error('At least 10 paths required for meaningful statistics');
  }

  // Extract base returns for bootstrap
  const baseReturns = extractReturns(bars);

  console.log(`Starting Monte Carlo simulation: ${numPaths} paths for ${symbol}`);
  const startTime = Date.now();

  const results = [];

  // Run simulations (sequential for now, can be parallelized with Workers)
  for (let i = 0; i < numPaths; i++) {
    const result = runSinglePath({
      bars,
      symbol,
      strategy,
      params,
      initialCapital,
      pathNum: i,
      seed: startSeed + i,
      baseReturns,
    });

    results.push(result);

    // Progress callback
    if (onProgress && (i + 1) % 50 === 0) {
      onProgress(i + 1, numPaths);
    }
  }

  const duration = Date.now() - startTime;
  console.log(`Monte Carlo completed: ${numPaths} paths in ${(duration / 1000).toFixed(1)}s`);

  return results;
}

/**
 * Run Monte Carlo simulation in batches (for progress updates)
 *
 * @param {object} params - Same as runMonteCarloSimulation
 * @param {number} batchSize - Batch size for progress updates
 * @returns {Promise<Array>} Array of simulation results
 */
export async function runMonteCarloInBatches(params, batchSize = 100) {
  const { numPaths = 1000, onProgress } = params;
  const numBatches = Math.ceil(numPaths / batchSize);

  const allResults = [];

  for (let batch = 0; batch < numBatches; batch++) {
    const batchStart = batch * batchSize;
    const batchEnd = Math.min(batchStart + batchSize, numPaths);
    const batchNumPaths = batchEnd - batchStart;

    const batchResults = await runMonteCarloSimulation({
      ...params,
      numPaths: batchNumPaths,
      startSeed: params.startSeed + batchStart,
      onProgress: null, // Disable inner progress
    });

    allResults.push(...batchResults);

    // Report batch progress
    if (onProgress) {
      onProgress(batchEnd, numPaths);
    }

    // Allow UI to update
    await new Promise(resolve => setTimeout(resolve, 0));
  }

  return allResults;
}

/**
 * Sample paths for visualization
 *
 * Returns a subset of paths for charting (to avoid overwhelming the UI)
 *
 * @param {Array} results - All simulation results
 * @param {number} numSamples - Number of paths to sample (default: 100)
 * @returns {Array} Sampled paths with metadata
 */
export function samplePathsForVisualization(results, numSamples = 100) {
  if (results.length <= numSamples) {
    return results;
  }

  // Sample evenly across results
  const step = results.length / numSamples;
  const sampled = [];

  for (let i = 0; i < numSamples; i++) {
    const idx = Math.floor(i * step);
    sampled.push(results[idx]);
  }

  // Always include best, median, and worst paths
  const sortedByReturn = [...results].sort((a, b) => a.totalReturn - b.totalReturn);
  const best = sortedByReturn[sortedByReturn.length - 1];
  const worst = sortedByReturn[0];
  const median = sortedByReturn[Math.floor(sortedByReturn.length / 2)];

  // Add if not already in sampled
  const pathNums = new Set(sampled.map(r => r.pathNum));
  if (!pathNums.has(best.pathNum)) sampled.push(best);
  if (!pathNums.has(worst.pathNum)) sampled.push(worst);
  if (!pathNums.has(median.pathNum)) sampled.push(median);

  return sampled;
}
