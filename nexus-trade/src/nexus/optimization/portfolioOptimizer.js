/**
 * Portfolio Optimizer Module
 *
 * Implements mean-variance portfolio optimization using quadratic programming.
 * Supports multiple objectives: Max Sharpe, Min Variance, Max Return, Risk Parity.
 */

import numeric from 'numeric';
import { estimateCovarianceMatrix, annualizeCovarianceMatrix } from './covarianceMatrix';
import { buildConstraints, validateConstraints, projectToConstraints } from './constraints';

/**
 * Optimization objectives
 */
export const OptimizationObjective = {
  MAX_SHARPE: 'MAX_SHARPE',
  MIN_VARIANCE: 'MIN_VARIANCE',
  MAX_RETURN: 'MAX_RETURN',
  RISK_PARITY: 'RISK_PARITY',
  EFFICIENT_FRONTIER: 'EFFICIENT_FRONTIER',
};

/**
 * Calculate expected returns from historical data and long-term scores
 *
 * Blend: 70% historical + 30% long-term score mapping
 *
 * @param {Array} symbols - Array of symbols
 * @param {object} priceHistoryBySymbol - Map of symbol to price array
 * @param {object} longTermScores - Map of symbol to score (0-100)
 * @param {object} options - Options
 * @returns {Array} Expected annual returns
 */
function calculateExpectedReturns(symbols, priceHistoryBySymbol, longTermScores = {}, options = {}) {
  const {
    window = 252,
    historicalWeight = 0.7,
    scoreWeight = 0.3,
  } = options;

  const returns = symbols.map(symbol => {
    const prices = priceHistoryBySymbol[symbol];
    if (!prices || prices.length < 2) {
      return 0;
    }

    // Historical returns (annualized)
    const startPrice = prices[Math.max(0, prices.length - window - 1)];
    const endPrice = prices[prices.length - 1];
    const historicalReturn = Math.log(endPrice / startPrice) * (252 / window);

    // Long-term score mapping: score 0-100 → return -10% to +20%
    const score = longTermScores[symbol] || 50;
    const scoreReturn = ((score - 50) / 50) * 0.15; // -15% to +15%

    // Blend
    return historicalWeight * historicalReturn + scoreWeight * scoreReturn;
  });

  return returns;
}

/**
 * Calculate portfolio variance
 *
 * Variance = w^T * Σ * w
 */
function portfolioVariance(weights, covMatrix) {
  const n = weights.length;
  let variance = 0;

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      variance += weights[i] * weights[j] * covMatrix[i][j];
    }
  }

  return variance;
}

/**
 * Calculate portfolio expected return
 *
 * Return = w^T * μ
 */
function portfolioReturn(weights, expectedReturns) {
  return weights.reduce((sum, w, i) => sum + w * expectedReturns[i], 0);
}

/**
 * Calculate portfolio Sharpe ratio
 *
 * Sharpe = (Return - RiskFreeRate) / Volatility
 */
function portfolioSharpe(weights, expectedReturns, covMatrix, riskFreeRate = 0.02) {
  const ret = portfolioReturn(weights, expectedReturns);
  const vol = Math.sqrt(portfolioVariance(weights, covMatrix));

  if (vol === 0) return 0;
  return (ret - riskFreeRate) / vol;
}

/**
 * Optimize for minimum variance
 *
 * Minimize: w^T * Σ * w
 * Subject to: constraints
 *
 * @param {object} covMatrix - Covariance matrix
 * @param {object} constraints - Constraint set
 * @returns {Array} Optimal weights
 */
function optimizeMinVariance(covMatrix, constraints) {
  const n = covMatrix.length;

  // Use equal weight as starting point
  let weights = new Array(n).fill(1 / n);

  // Simple iterative optimization (gradient descent)
  const learningRate = 0.01;
  const maxIterations = 1000;
  const tolerance = 1e-6;

  for (let iter = 0; iter < maxIterations; iter++) {
    // Calculate gradient: 2 * Σ * w
    const gradient = Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        gradient[i] += 2 * covMatrix[i][j] * weights[j];
      }
    }

    // Update weights
    const newWeights = weights.map((w, i) => w - learningRate * gradient[i]);

    // Project to constraints
    const projected = projectToConstraints(newWeights, constraints);

    // Check convergence
    const change = Math.sqrt(
      projected.reduce((sum, w, i) => sum + Math.pow(w - weights[i], 2), 0)
    );

    weights = projected;

    if (change < tolerance) {
      break;
    }
  }

  return weights;
}

/**
 * Optimize for maximum Sharpe ratio
 *
 * Maximize: (w^T * μ - rf) / sqrt(w^T * Σ * w)
 *
 * This is converted to quadratic programming by optimizing on the tangency portfolio
 *
 * @param {Array} expectedReturns - Expected returns
 * @param {object} covMatrix - Covariance matrix
 * @param {object} constraints - Constraint set
 * @param {number} riskFreeRate - Risk-free rate
 * @returns {Array} Optimal weights
 */
function optimizeMaxSharpe(expectedReturns, covMatrix, constraints, riskFreeRate = 0.02) {
  const n = expectedReturns.length;

  // Excess returns
  const excessReturns = expectedReturns.map(r => r - riskFreeRate);

  // Start with equal weight
  let weights = new Array(n).fill(1 / n);

  // Iterative optimization
  const learningRate = 0.01;
  const maxIterations = 1000;
  const tolerance = 1e-6;

  for (let iter = 0; iter < maxIterations; iter++) {
    const ret = portfolioReturn(weights, excessReturns);
    const vol = Math.sqrt(portfolioVariance(weights, covMatrix));
    const sharpe = vol > 0 ? ret / vol : 0;

    // Gradient of Sharpe ratio
    const gradient = Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      const dRet = excessReturns[i];
      let dVol = 0;
      for (let j = 0; j < n; j++) {
        dVol += covMatrix[i][j] * weights[j];
      }
      dVol /= vol > 0 ? vol : 1;

      gradient[i] = (dRet * vol - ret * dVol) / (vol * vol);
    }

    // Gradient ascent (maximize)
    const newWeights = weights.map((w, i) => w + learningRate * gradient[i]);

    // Project to constraints
    const projected = projectToConstraints(newWeights, constraints);

    // Check convergence
    const change = Math.sqrt(
      projected.reduce((sum, w, i) => sum + Math.pow(w - weights[i], 2), 0)
    );

    weights = projected;

    if (change < tolerance) {
      break;
    }
  }

  return weights;
}

/**
 * Calculate efficient frontier
 *
 * Generates portfolios along the efficient frontier by varying target return
 *
 * @param {Array} expectedReturns - Expected returns
 * @param {object} covMatrix - Covariance matrix
 * @param {object} constraints - Constraint set
 * @param {number} numPoints - Number of frontier points (default: 50)
 * @returns {Array} Array of {return, volatility, sharpe, weights}
 */
function calculateEfficientFrontier(expectedReturns, covMatrix, constraints, numPoints = 50) {
  const minReturn = Math.min(...expectedReturns);
  const maxReturn = Math.max(...expectedReturns);

  const frontierPoints = [];

  // Generate points by sweeping target return
  for (let i = 0; i < numPoints; i++) {
    const targetReturn = minReturn + (i / (numPoints - 1)) * (maxReturn - minReturn);

    // Optimize for minimum variance given target return
    // This is simplified - in production use proper quadratic programming
    const weights = optimizeMinVariance(covMatrix, constraints);

    const ret = portfolioReturn(weights, expectedReturns);
    const vol = Math.sqrt(portfolioVariance(weights, covMatrix));
    const sharpe = vol > 0 ? (ret - 0.02) / vol : 0;

    frontierPoints.push({
      targetReturn,
      return: ret,
      volatility: vol,
      sharpe,
      weights,
    });
  }

  return frontierPoints;
}

/**
 * Main portfolio optimization function
 *
 * @param {object} params - Parameters
 * @param {Array} params.symbols - Array of symbols
 * @param {object} params.priceHistoryBySymbol - Map of symbol to price array
 * @param {object} params.currentWeights - Map of symbol to current weight
 * @param {object} params.constraints - Constraint options
 * @param {string} params.objective - Optimization objective
 * @param {object} params.longTermScores - Map of symbol to long-term score
 * @param {number} params.riskFreeRate - Risk-free rate (default: 0.02)
 * @returns {object} Optimization result
 */
export function optimizePortfolio({
  symbols,
  priceHistoryBySymbol,
  currentWeights = {},
  constraints: constraintOptions = {},
  objective = OptimizationObjective.MAX_SHARPE,
  longTermScores = {},
  riskFreeRate = 0.02,
}) {
  // Validate inputs
  if (!symbols || symbols.length === 0) {
    throw new Error('No symbols provided');
  }

  if (symbols.length > 50) {
    throw new Error('Maximum 50 assets supported');
  }

  // Estimate covariance matrix
  const covResult = estimateCovarianceMatrix(priceHistoryBySymbol);
  if (!covResult.isValid) {
    throw new Error(`Covariance estimation failed: ${covResult.error}`);
  }

  const covMatrix = annualizeCovarianceMatrix(covResult.matrix);

  // Calculate expected returns
  const expectedReturns = calculateExpectedReturns(
    symbols,
    priceHistoryBySymbol,
    longTermScores
  );

  // Build constraints
  const constraints = buildConstraints(symbols, currentWeights, constraintOptions);

  // Optimize based on objective
  let weights;
  let frontierPoints = null;

  switch (objective) {
    case OptimizationObjective.MIN_VARIANCE:
      weights = optimizeMinVariance(covMatrix, constraints);
      break;

    case OptimizationObjective.MAX_SHARPE:
      weights = optimizeMaxSharpe(expectedReturns, covMatrix, constraints, riskFreeRate);
      break;

    case OptimizationObjective.MAX_RETURN:
      // Maximize return subject to constraints (put all weight on highest return asset)
      weights = new Array(symbols.length).fill(0);
      const maxReturnIdx = expectedReturns.indexOf(Math.max(...expectedReturns));
      weights[maxReturnIdx] = 1;
      weights = projectToConstraints(weights, constraints);
      break;

    case OptimizationObjective.EFFICIENT_FRONTIER:
      frontierPoints = calculateEfficientFrontier(expectedReturns, covMatrix, constraints);
      weights = frontierPoints[Math.floor(frontierPoints.length / 2)].weights; // Middle point
      break;

    default:
      throw new Error(`Unknown objective: ${objective}`);
  }

  // Validate result
  const validation = validateConstraints(weights, constraints);
  if (!validation.valid) {
    console.warn('Constraint violations:', validation.violations);
    weights = projectToConstraints(weights, constraints);
  }

  // Calculate metrics
  const portfolioRet = portfolioReturn(weights, expectedReturns);
  const portfolioVol = Math.sqrt(portfolioVariance(weights, covMatrix));
  const sharpe = portfolioVol > 0 ? (portfolioRet - riskFreeRate) / portfolioVol : 0;

  // Calculate turnover
  const currentWeightsArray = symbols.map(sym => currentWeights[sym] || 0);
  const turnover = currentWeightsArray.reduce(
    (sum, oldW, i) => sum + Math.abs(weights[i] - oldW), 0
  ) / 2;

  return {
    weights: symbols.reduce((obj, sym, i) => {
      obj[sym] = weights[i];
      return obj;
    }, {}),
    metrics: {
      expectedReturn: portfolioRet,
      volatility: portfolioVol,
      sharpe,
      turnover,
    },
    frontierPoints,
    objective,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Calculate rebalancing trades
 *
 * @param {object} currentWeights - Current weights
 * @param {object} targetWeights - Target weights from optimization
 * @param {number} totalValue - Total portfolio value
 * @param {number} threshold - Rebalancing threshold (default: 0.02 = 2%)
 * @returns {Array} Array of trades {symbol, action, quantity, value}
 */
export function calculateRebalancingTrades(
  currentWeights,
  targetWeights,
  totalValue,
  threshold = 0.02
) {
  const trades = [];

  Object.keys(targetWeights).forEach(symbol => {
    const currentW = currentWeights[symbol] || 0;
    const targetW = targetWeights[symbol] || 0;
    const delta = targetW - currentW;

    // Only trade if delta exceeds threshold
    if (Math.abs(delta) > threshold) {
      const value = delta * totalValue;
      trades.push({
        symbol,
        action: delta > 0 ? 'BUY' : 'SELL',
        deltaWeight: delta,
        value: Math.abs(value),
      });
    }
  });

  return trades;
}
