/**
 * Covariance Matrix Estimation Module
 *
 * Estimates covariance matrices from historical returns with Ledoit-Wolf shrinkage
 * for improved stability and reduced estimation error.
 */

import { calcStd } from '../indicators';

/**
 * Compute returns from price history
 *
 * @param {Array} prices - Array of prices
 * @param {string} method - 'log' or 'simple' (default: 'log')
 * @returns {Array} Array of returns
 */
export function computeReturns(prices, method = 'log') {
  const returns = [];

  for (let i = 1; i < prices.length; i++) {
    if (method === 'log') {
      returns.push(Math.log(prices[i] / prices[i - 1]));
    } else {
      returns.push((prices[i] - prices[i - 1]) / prices[i - 1]);
    }
  }

  return returns;
}

/**
 * Calculate mean of an array
 */
function mean(arr) {
  return arr.reduce((sum, val) => sum + val, 0) / arr.length;
}

/**
 * Calculate sample covariance between two return series
 */
function covariance(returns1, returns2) {
  const n = Math.min(returns1.length, returns2.length);
  if (n === 0) return 0;

  const mean1 = mean(returns1.slice(-n));
  const mean2 = mean(returns2.slice(-n));

  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += (returns1[returns1.length - n + i] - mean1) * (returns2[returns2.length - n + i] - mean2);
  }

  return sum / (n - 1); // Sample covariance (n-1 for unbiased estimator)
}

/**
 * Calculate sample covariance matrix
 *
 * @param {object} returnsBySymbol - Map of symbol to returns array
 * @returns {object} { symbols, matrix }
 */
export function calculateSampleCovariance(returnsBySymbol) {
  const symbols = Object.keys(returnsBySymbol);
  const n = symbols.length;
  const matrix = Array(n).fill(0).map(() => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      matrix[i][j] = covariance(returnsBySymbol[symbols[i]], returnsBySymbol[symbols[j]]);
    }
  }

  return { symbols, matrix };
}

/**
 * Calculate variance (diagonal of covariance matrix)
 */
function variance(returns) {
  if (returns.length === 0) return 0;
  const m = mean(returns);
  const sumSq = returns.reduce((sum, r) => sum + Math.pow(r - m, 2), 0);
  return sumSq / (returns.length - 1);
}

/**
 * Calculate Ledoit-Wolf shrinkage target (constant correlation model)
 *
 * Target matrix has:
 * - Diagonal: sample variances
 * - Off-diagonal: average correlation * sqrt(var_i * var_j)
 */
function calculateShrinkageTarget(symbols, returnsBySymbol, sampleCov) {
  const n = symbols.length;
  const target = Array(n).fill(0).map(() => Array(n).fill(0));

  // Calculate variances (diagonal)
  const variances = symbols.map(sym => variance(returnsBySymbol[sym]));

  // Calculate average correlation
  let sumCorr = 0;
  let count = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i !== j) {
        const corr = sampleCov[i][j] / Math.sqrt(variances[i] * variances[j]);
        if (isFinite(corr)) {
          sumCorr += corr;
          count++;
        }
      }
    }
  }
  const avgCorr = count > 0 ? sumCorr / count : 0;

  // Build target matrix
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (i === j) {
        target[i][j] = variances[i];
      } else {
        target[i][j] = avgCorr * Math.sqrt(variances[i] * variances[j]);
      }
    }
  }

  return target;
}

/**
 * Calculate optimal shrinkage intensity (Ledoit-Wolf formula)
 *
 * Simplified implementation - in production, use full Ledoit-Wolf estimator
 */
function calculateShrinkageIntensity(symbols, returnsBySymbol, sampleCov, target) {
  const T = returnsBySymbol[symbols[0]].length; // Number of observations
  const n = symbols.length;

  // Estimate shrinkage intensity
  // Simplified: shrinkage = min(1, (n / T) * 0.5)
  // Full formula would calculate sample variance of covariance estimator
  const shrinkage = Math.min(1, Math.max(0, (n / T) * 0.5));

  return shrinkage;
}

/**
 * Apply Ledoit-Wolf shrinkage
 *
 * Shrunk = (1 - delta) * Sample + delta * Target
 */
function applyShrinkage(sampleCov, target, delta) {
  const n = sampleCov.length;
  const shrunk = Array(n).fill(0).map(() => Array(n).fill(0));

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      shrunk[i][j] = (1 - delta) * sampleCov[i][j] + delta * target[i][j];
    }
  }

  return shrunk;
}

/**
 * Estimate covariance matrix with Ledoit-Wolf shrinkage
 *
 * @param {object} priceHistoryBySymbol - Map of symbol to price array
 * @param {object} options - Options
 * @param {number} options.window - Rolling window size (default: 252 = 1 year)
 * @param {boolean} options.useShrinkage - Apply Ledoit-Wolf shrinkage (default: true)
 * @param {number} options.minObservations - Minimum observations required (default: 60)
 * @returns {object} { symbols, matrix, shrinkage, isValid }
 */
export function estimateCovarianceMatrix(priceHistoryBySymbol, options = {}) {
  const {
    window = 252,
    useShrinkage = true,
    minObservations = 60,
  } = options;

  // Validate inputs
  const symbols = Object.keys(priceHistoryBySymbol);
  if (symbols.length === 0) {
    throw new Error('No symbols provided');
  }

  // Compute returns for each symbol
  const returnsBySymbol = {};
  let minLength = Infinity;

  for (const symbol of symbols) {
    const prices = priceHistoryBySymbol[symbol];
    if (!Array.isArray(prices) || prices.length < 2) {
      throw new Error(`Invalid price history for ${symbol}`);
    }

    const returns = computeReturns(prices.slice(-window - 1)); // +1 for returns calculation
    returnsBySymbol[symbol] = returns;
    minLength = Math.min(minLength, returns.length);
  }

  // Check minimum observations
  if (minLength < minObservations) {
    return {
      symbols,
      matrix: null,
      shrinkage: null,
      isValid: false,
      error: `Insufficient observations: ${minLength} < ${minObservations}`,
    };
  }

  // Calculate sample covariance
  const { matrix: sampleCov } = calculateSampleCovariance(returnsBySymbol);

  // Apply shrinkage if enabled
  let finalMatrix = sampleCov;
  let shrinkageIntensity = 0;

  if (useShrinkage) {
    const target = calculateShrinkageTarget(symbols, returnsBySymbol, sampleCov);
    shrinkageIntensity = calculateShrinkageIntensity(symbols, returnsBySymbol, sampleCov, target);
    finalMatrix = applyShrinkage(sampleCov, target, shrinkageIntensity);
  }

  // Validate matrix (check for NaN, Inf)
  const isValid = finalMatrix.every(row => row.every(val => isFinite(val)));

  return {
    symbols,
    matrix: finalMatrix,
    shrinkage: shrinkageIntensity,
    observations: minLength,
    isValid,
  };
}

/**
 * Annualize covariance matrix (daily to annual)
 *
 * Annual covariance = Daily covariance * 252
 */
export function annualizeCovarianceMatrix(dailyMatrix, tradingDaysPerYear = 252) {
  return dailyMatrix.map(row => row.map(val => val * tradingDaysPerYear));
}

/**
 * Calculate correlation matrix from covariance matrix
 */
export function covarianceToCorrelation(covMatrix) {
  const n = covMatrix.length;
  const corrMatrix = Array(n).fill(0).map(() => Array(n).fill(0));

  // Extract standard deviations (sqrt of diagonal)
  const stdDevs = covMatrix.map((row, i) => Math.sqrt(row[i]));

  // Calculate correlations
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      if (stdDevs[i] === 0 || stdDevs[j] === 0) {
        corrMatrix[i][j] = i === j ? 1 : 0;
      } else {
        corrMatrix[i][j] = covMatrix[i][j] / (stdDevs[i] * stdDevs[j]);
      }
    }
  }

  return corrMatrix;
}

/**
 * Check if matrix is positive semi-definite
 *
 * Simplified check: all diagonal elements >= 0
 */
export function isPositiveSemiDefinite(matrix) {
  return matrix.every((row, i) => row[i] >= 0);
}
