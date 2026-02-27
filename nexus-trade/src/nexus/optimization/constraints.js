/**
 * Portfolio Constraints Module
 *
 * Generates constraints for portfolio optimization:
 * - Position bounds (min/max weight per asset)
 * - Sector exposure limits
 * - Budget constraint (weights sum to 1)
 * - Turnover limits
 */

// Import sector mapping from risk engine
import { SYMBOL_SECTOR_MAP } from '../riskEngine';

/**
 * Default constraint parameters
 */
export const DEFAULT_CONSTRAINTS = {
  maxPositionPct: 20, // Max 20% per position
  minPositionPct: 0, // Min 0% (can be 0)
  maxSectorPct: 40, // Max 40% per sector
  maxTurnover: 0.5, // Max 50% turnover from current weights
  allowShort: false, // No short positions
};

/**
 * Generate position bound constraints
 *
 * For each asset i: minWeight <= w_i <= maxWeight
 *
 * @param {Array} symbols - Array of symbols
 * @param {object} options - Constraint options
 * @returns {object} { lower, upper }
 */
export function generatePositionBounds(symbols, options = {}) {
  const {
    maxPositionPct = DEFAULT_CONSTRAINTS.maxPositionPct,
    minPositionPct = DEFAULT_CONSTRAINTS.minPositionPct,
    allowShort = DEFAULT_CONSTRAINTS.allowShort,
  } = options;

  const n = symbols.length;
  const lower = new Array(n).fill(allowShort ? -maxPositionPct / 100 : minPositionPct / 100);
  const upper = new Array(n).fill(maxPositionPct / 100);

  return { lower, upper };
}

/**
 * Get sector for a symbol
 */
function getSector(symbol) {
  return SYMBOL_SECTOR_MAP[symbol] || 'Unknown';
}

/**
 * Generate sector exposure constraints
 *
 * For each sector s: sum(w_i for i in sector s) <= maxSectorPct
 *
 * Returns constraint matrix A and bounds b such that A * w <= b
 *
 * @param {Array} symbols - Array of symbols
 * @param {object} options - Constraint options
 * @returns {object} { A, b, sectors }
 */
export function generateSectorConstraints(symbols, options = {}) {
  const {
    maxSectorPct = DEFAULT_CONSTRAINTS.maxSectorPct,
  } = options;

  // Group symbols by sector
  const sectorGroups = {};
  symbols.forEach((symbol, idx) => {
    const sector = getSector(symbol);
    if (!sectorGroups[sector]) {
      sectorGroups[sector] = [];
    }
    sectorGroups[sector].push(idx);
  });

  // Build constraint matrix
  const sectors = Object.keys(sectorGroups);
  const A = [];
  const b = [];

  sectors.forEach(sector => {
    const indices = sectorGroups[sector];
    const row = new Array(symbols.length).fill(0);
    indices.forEach(idx => {
      row[idx] = 1;
    });
    A.push(row);
    b.push(maxSectorPct / 100);
  });

  return {
    A: A.length > 0 ? A : null,
    b: b.length > 0 ? b : null,
    sectors: sectorGroups,
  };
}

/**
 * Generate budget constraint (weights sum to 1)
 *
 * sum(w_i) = 1
 *
 * Returns equality constraint: Aeq * w = beq
 *
 * @param {number} n - Number of assets
 * @returns {object} { Aeq, beq }
 */
export function generateBudgetConstraint(n) {
  const Aeq = [new Array(n).fill(1)];
  const beq = [1.0];

  return { Aeq, beq };
}

/**
 * Generate turnover constraint
 *
 * sum(|w_new - w_old|) <= maxTurnover
 *
 * This is converted to linear constraints:
 * w_new - w_old <= turnover_pos
 * w_old - w_new <= turnover_pos
 * sum(turnover_pos) <= maxTurnover
 *
 * @param {Array} currentWeights - Current portfolio weights
 * @param {object} options - Constraint options
 * @returns {object} { penalty, maxTurnover } for soft constraint
 */
export function generateTurnoverConstraint(currentWeights, options = {}) {
  const {
    maxTurnover = DEFAULT_CONSTRAINTS.maxTurnover,
    turnoverPenalty = 0.01, // Cost per unit of turnover
  } = options;

  // Return as soft constraint (penalty in objective)
  return {
    currentWeights: currentWeights || [],
    maxTurnover,
    penalty: turnoverPenalty,
  };
}

/**
 * Calculate turnover from weight changes
 *
 * Turnover = sum(|w_new - w_old|) / 2
 * (Divided by 2 because buying one asset means selling another)
 *
 * @param {Array} newWeights - New portfolio weights
 * @param {Array} oldWeights - Old portfolio weights
 * @returns {number} Turnover (0 to 1)
 */
export function calculateTurnover(newWeights, oldWeights) {
  if (!oldWeights || oldWeights.length === 0) {
    return 0;
  }

  const n = Math.min(newWeights.length, oldWeights.length);
  let sumAbsDiff = 0;

  for (let i = 0; i < n; i++) {
    sumAbsDiff += Math.abs(newWeights[i] - (oldWeights[i] || 0));
  }

  return sumAbsDiff / 2;
}

/**
 * Build complete constraint set for optimization
 *
 * @param {Array} symbols - Array of symbols
 * @param {object} currentWeights - Map of symbol to current weight
 * @param {object} options - Constraint options
 * @returns {object} Complete constraint set
 */
export function buildConstraints(symbols, currentWeights = {}, options = {}) {
  // Position bounds
  const { lower, upper } = generatePositionBounds(symbols, options);

  // Budget constraint
  const { Aeq, beq } = generateBudgetConstraint(symbols.length);

  // Sector constraints
  const { A: Asector, b: bsector, sectors } = generateSectorConstraints(symbols, options);

  // Turnover constraint
  const currentWeightsArray = symbols.map(sym => currentWeights[sym] || 0);
  const turnover = generateTurnoverConstraint(currentWeightsArray, options);

  return {
    // Box constraints (simple bounds)
    lower,
    upper,

    // Equality constraints: Aeq * w = beq
    Aeq,
    beq,

    // Inequality constraints: A * w <= b
    A: Asector,
    b: bsector,

    // Soft constraints (via penalty in objective)
    turnover,

    // Metadata
    sectors,
    symbols,
  };
}

/**
 * Validate that weights satisfy constraints
 *
 * @param {Array} weights - Portfolio weights
 * @param {object} constraints - Constraint set from buildConstraints
 * @param {number} tolerance - Numerical tolerance
 * @returns {object} { valid, violations }
 */
export function validateConstraints(weights, constraints, tolerance = 1e-6) {
  const violations = [];

  // Check box constraints
  weights.forEach((w, i) => {
    if (w < constraints.lower[i] - tolerance) {
      violations.push(`Weight ${i} too low: ${w} < ${constraints.lower[i]}`);
    }
    if (w > constraints.upper[i] + tolerance) {
      violations.push(`Weight ${i} too high: ${w} > ${constraints.upper[i]}`);
    }
  });

  // Check budget constraint
  const sumWeights = weights.reduce((sum, w) => sum + w, 0);
  if (Math.abs(sumWeights - 1.0) > tolerance) {
    violations.push(`Budget violated: sum(weights) = ${sumWeights} != 1.0`);
  }

  // Check sector constraints
  if (constraints.A && constraints.b) {
    constraints.A.forEach((row, i) => {
      const sectorWeight = row.reduce((sum, a, j) => sum + a * weights[j], 0);
      if (sectorWeight > constraints.b[i] + tolerance) {
        violations.push(`Sector constraint ${i} violated: ${sectorWeight} > ${constraints.b[i]}`);
      }
    });
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}

/**
 * Project weights to satisfy constraints (simple projection)
 *
 * Clamps to bounds and normalizes to sum to 1
 *
 * @param {Array} weights - Unconstrained weights
 * @param {object} constraints - Constraint set
 * @returns {Array} Projected weights
 */
export function projectToConstraints(weights, constraints) {
  // Clamp to box constraints
  const clamped = weights.map((w, i) =>
    Math.max(constraints.lower[i], Math.min(constraints.upper[i], w))
  );

  // Normalize to satisfy budget constraint
  const sum = clamped.reduce((s, w) => s + w, 0);
  if (sum === 0) {
    // Equal weight fallback
    return new Array(weights.length).fill(1 / weights.length);
  }

  return clamped.map(w => w / sum);
}
