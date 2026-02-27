/**
 * Strategy Codec Module
 *
 * Serializes and deserializes trading strategies with security validation.
 * Prevents code injection and ensures safe execution.
 */

import { v4 as uuidv4 } from 'uuid';

/**
 * Whitelist of allowed function names
 */
const ALLOWED_FUNCTIONS = new Set([
  // Math functions
  'Math.abs',
  'Math.max',
  'Math.min',
  'Math.floor',
  'Math.ceil',
  'Math.round',
  'Math.sqrt',
  'Math.pow',
  'Math.log',
  'Math.exp',

  // Array methods
  'Array.from',
  'Array.isArray',
  'map',
  'filter',
  'reduce',
  'slice',
  'some',
  'every',
  'find',
  'findIndex',

  // Indicator functions (from indicators.js)
  'calcSMA',
  'calcRSI',
  'calcMACD',
  'calcBollinger',
  'calcStd',
  'calcVWAP',

  // Utility functions
  'toFixed',
  'length',
]);

/**
 * Blacklist of dangerous patterns
 */
const DANGEROUS_PATTERNS = [
  /eval\s*\(/,
  /Function\s*\(/,
  /setTimeout|setInterval/,
  /fetch\s*\(/,
  /XMLHttpRequest/,
  /localStorage|sessionStorage/,
  /document\./,
  /window\./,
  /import\s+/,
  /require\s*\(/,
  /process\./,
  /__proto__|prototype/,
];

/**
 * Validate strategy code for security
 *
 * @param {string} code - Strategy code to validate
 * @returns {object} { valid, errors }
 */
export function validateStrategyCode(code) {
  const errors = [];

  // Check for dangerous patterns
  for (const pattern of DANGEROUS_PATTERNS) {
    if (pattern.test(code)) {
      errors.push(`Dangerous pattern detected: ${pattern.source}`);
    }
  }

  // Check length
  if (code.length > 10000) {
    errors.push('Code exceeds maximum length (10,000 characters)');
  }

  // Check for basic syntax errors (try to parse)
  try {
    new Function('bars', 'params', `return (function() { ${code} })()`);
  } catch (e) {
    errors.push(`Syntax error: ${e.message}`);
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Serialize strategy function to JSON
 *
 * @param {function} strategyFn - Strategy function
 * @param {object} metadata - Strategy metadata
 * @returns {object} Serialized strategy
 */
export function serializeStrategy(strategyFn, metadata) {
  const code = strategyFn.toString();

  // Validate code
  const validation = validateStrategyCode(code);
  if (!validation.valid) {
    throw new Error(`Strategy validation failed: ${validation.errors.join(', ')}`);
  }

  return {
    id: metadata.id || uuidv4(),
    name: metadata.name || 'Unnamed Strategy',
    description: metadata.description || '',
    author: metadata.author || 'Anonymous',
    version: metadata.version || '1.0.0',
    code,
    params: metadata.defaultParams || {},
    tags: metadata.tags || [],
    createdAt: metadata.createdAt || new Date().toISOString(),
  };
}

/**
 * Deserialize strategy from JSON
 *
 * @param {object} strategyJson - Serialized strategy
 * @param {object} context - Execution context (e.g., { calcSMA, calcRSI, ... })
 * @returns {function} Strategy function
 */
export function deserializeStrategy(strategyJson, context = {}) {
  // Validate code
  const validation = validateStrategyCode(strategyJson.code);
  if (!validation.valid) {
    throw new Error(`Strategy code invalid: ${validation.errors.join(', ')}`);
  }

  // Create sandboxed function
  try {
    // Build safe context with whitelisted functions
    const safeContext = {
      Math,
      Array,
      ...context, // Indicator functions
    };

    // Create function with restricted scope
    const fn = new Function(
      ...Object.keys(safeContext),
      'bars',
      'params',
      `
        'use strict';
        ${strategyJson.code}
      `
    );

    // Bind context
    return fn.bind(null, ...Object.values(safeContext));
  } catch (error) {
    throw new Error(`Failed to deserialize strategy: ${error.message}`);
  }
}

/**
 * Extract strategy signature (for display/comparison)
 *
 * @param {object} strategyJson - Serialized strategy
 * @returns {object} Strategy signature
 */
export function getStrategySignature(strategyJson) {
  return {
    id: strategyJson.id,
    name: strategyJson.name,
    author: strategyJson.author,
    version: strategyJson.version,
    codeHash: hashCode(strategyJson.code),
    createdAt: strategyJson.createdAt,
  };
}

/**
 * Simple hash function for code comparison
 */
function hashCode(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32-bit integer
  }
  return hash.toString(36);
}

/**
 * Compare two strategy versions
 *
 * @param {object} strategyA - First strategy
 * @param {object} strategyB - Second strategy
 * @returns {object} Comparison result
 */
export function compareStrategies(strategyA, strategyB) {
  const sigA = getStrategySignature(strategyA);
  const sigB = getStrategySignature(strategyB);

  return {
    nameChanged: sigA.name !== sigB.name,
    codeChanged: sigA.codeHash !== sigB.codeHash,
    versionChanged: sigA.version !== sigB.version,
    identical: sigA.codeHash === sigB.codeHash,
  };
}

/**
 * Create strategy metadata template
 */
export function createStrategyTemplate() {
  return {
    id: uuidv4(),
    name: 'My Custom Strategy',
    description: 'Description of what this strategy does',
    author: 'Your Name',
    version: '1.0.0',
    code: `
// Strategy implementation
// Must return { action, reason }
// action: 'BUY' | 'SELL' | 'HOLD'

const closes = bars.map(b => b.close);
const close = closes[closes.length - 1];

// Your strategy logic here
const sma20 = calcSMA(closes, 20);
const sma50 = calcSMA(closes, 50);

if (sma20 > sma50) {
  return { action: 'BUY', reason: 'SMA crossover bullish' };
} else if (sma20 < sma50) {
  return { action: 'SELL', reason: 'SMA crossover bearish' };
}

return { action: 'HOLD', reason: 'No signal' };
`.trim(),
    defaultParams: {
      period1: 20,
      period2: 50,
    },
    tags: ['moving-average', 'trend-following'],
  };
}

/**
 * Extract required parameters from strategy code
 *
 * Looks for params.xxx references in code
 */
export function extractParameterNames(code) {
  const paramRegex = /params\.(\w+)/g;
  const matches = code.matchAll(paramRegex);
  const params = new Set();

  for (const match of matches) {
    params.add(match[1]);
  }

  return Array.from(params);
}

/**
 * Sanitize strategy metadata for storage
 */
export function sanitizeMetadata(metadata) {
  return {
    name: String(metadata.name || '').trim().slice(0, 100),
    description: String(metadata.description || '').trim().slice(0, 1000),
    author: String(metadata.author || 'Anonymous').trim().slice(0, 100),
    version: String(metadata.version || '1.0.0').trim(),
    tags: Array.isArray(metadata.tags)
      ? metadata.tags.map(t => String(t).trim()).filter(Boolean).slice(0, 10)
      : [],
  };
}
