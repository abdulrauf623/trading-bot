/**
 * Timeframe Aggregator Module
 *
 * Combines short-term trading signals with long-term fundamental analysis
 * using veto logic (avoid bad trades) and enhancement logic (boost good trades).
 */

/**
 * Signal action types
 */
export const SignalAction = {
  STRONG_BUY: 'STRONG_BUY',
  BUY: 'BUY',
  HOLD: 'HOLD',
  SELL: 'SELL',
  STRONG_SELL: 'STRONG_SELL',
};

/**
 * Veto reasons
 */
const VetoReason = {
  RED_FLAGS: 'Red flags detected (lawsuit/regulatory/investigation)',
  LOW_SCORE: 'Low long-term fundamental score',
  WEAK_FINANCIALS: 'Weak financial health',
  POOR_VALUATION: 'Poor valuation metrics',
  NEGATIVE_NEWS: 'Overwhelmingly negative news sentiment',
};

/**
 * Enhancement reasons
 */
const EnhancementReason = {
  STRONG_FUNDAMENTALS: 'Strong fundamental score',
  GREEN_FLAGS: 'Positive catalysts detected',
  HIGH_QUALITY: 'High quality metrics',
  UNDERVALUED: 'Attractive valuation',
};

/**
 * Calculate confidence score based on long-term context
 *
 * @param {object} longTermContext - Long-term evaluation data
 * @returns {number} Confidence multiplier (0.3 to 1.0)
 */
function calculateConfidence(longTermContext) {
  const { score, blocks, redFlags, greenFlags } = longTermContext;

  let confidence = 0.7; // Base confidence

  // Adjust for overall score
  if (score >= 80) confidence += 0.2;
  else if (score >= 70) confidence += 0.15;
  else if (score >= 60) confidence += 0.05;
  else if (score < 40) confidence -= 0.2;
  else if (score < 50) confidence -= 0.1;

  // Adjust for block consistency
  const blockValues = Object.values(blocks);
  const avgBlock = blockValues.reduce((a, b) => a + b, 0) / blockValues.length;
  const blockStd = Math.sqrt(
    blockValues.reduce((sum, val) => sum + Math.pow(val - avgBlock, 2), 0) / blockValues.length
  );

  // Low standard deviation = consistent scores = higher confidence
  if (blockStd < 10) confidence += 0.05;
  else if (blockStd > 20) confidence -= 0.05;

  // Adjust for flags
  if (redFlags.length > 0) confidence -= Math.min(0.3, redFlags.length * 0.1);
  if (greenFlags.length > 0) confidence += Math.min(0.1, greenFlags.length * 0.05);

  // Clamp to valid range
  return Math.max(0.3, Math.min(1.0, confidence));
}

/**
 * Check if short-term BUY signal should be vetoed
 *
 * @param {object} shortTermSignal - Short-term trading signal
 * @param {object} longTermContext - Long-term evaluation data
 * @param {object} riskParams - Risk parameters
 * @returns {object|null} Veto result or null if no veto
 */
function checkVeto(shortTermSignal, longTermContext, riskParams = {}) {
  const { score, blocks, redFlags } = longTermContext;

  // Veto 1: Red flags (high severity)
  const criticalRedFlags = redFlags.filter(flag =>
    flag.tags?.some(tag => ['lawsuit', 'regulatory', 'investigation', 'bankruptcy'].includes(tag))
  );

  if (criticalRedFlags.length > 0) {
    return {
      action: SignalAction.HOLD,
      reason: VetoReason.RED_FLAGS,
      confidence: 0.3,
      vetoDetails: {
        type: 'RED_FLAGS',
        count: criticalRedFlags.length,
        flags: criticalRedFlags.slice(0, 3).map(f => f.title || f.headline),
      },
    };
  }

  // Veto 2: Very low fundamental score
  const scoreThreshold = riskParams.minLongTermScore || 35;
  if (score < scoreThreshold) {
    return {
      action: SignalAction.HOLD,
      reason: `${VetoReason.LOW_SCORE} (${score}/100)`,
      confidence: 0.4,
      vetoDetails: {
        type: 'LOW_SCORE',
        score,
        threshold: scoreThreshold,
      },
    };
  }

  // Veto 3: Critical weakness in fundamentals
  if (blocks.financial < 30) {
    return {
      action: SignalAction.HOLD,
      reason: `${VetoReason.WEAK_FINANCIALS} (${blocks.financial}/100)`,
      confidence: 0.4,
      vetoDetails: {
        type: 'WEAK_FINANCIALS',
        financialScore: blocks.financial,
      },
    };
  }

  // Veto 4: Extremely poor valuation
  if (blocks.valuation < 25) {
    return {
      action: SignalAction.HOLD,
      reason: `${VetoReason.POOR_VALUATION} (${blocks.valuation}/100)`,
      confidence: 0.45,
      vetoDetails: {
        type: 'POOR_VALUATION',
        valuationScore: blocks.valuation,
      },
    };
  }

  return null; // No veto
}

/**
 * Check if short-term signal should be enhanced
 *
 * @param {object} shortTermSignal - Short-term trading signal
 * @param {object} longTermContext - Long-term evaluation data
 * @returns {object|null} Enhancement result or null if no enhancement
 */
function checkEnhancement(shortTermSignal, longTermContext) {
  const { score, blocks, greenFlags } = longTermContext;

  // Enhancement 1: Strong fundamentals + BUY → STRONG_BUY
  if (shortTermSignal.action === SignalAction.BUY && score >= 70) {
    const reasons = [];

    if (score >= 80) reasons.push(`Excellent score (${score}/100)`);
    else reasons.push(`Strong score (${score}/100)`);

    if (blocks.quality >= 75) reasons.push('High quality');
    if (blocks.growth >= 75) reasons.push('Strong growth');
    if (blocks.valuation >= 70) reasons.push('Attractive valuation');

    if (greenFlags.length > 0) {
      reasons.push(`${greenFlags.length} positive catalyst${greenFlags.length > 1 ? 's' : ''}`);
    }

    return {
      action: SignalAction.STRONG_BUY,
      reason: `${shortTermSignal.reason} + ${reasons.join(', ')}`,
      confidence: 0.9,
      enhancementDetails: {
        type: 'STRONG_FUNDAMENTALS',
        score,
        blocks,
        catalysts: greenFlags.slice(0, 3).map(f => f.title || f.headline),
      },
    };
  }

  // Enhancement 2: Moderate fundamentals + SELL signal
  // If fundamentals are actually good but technicals say sell, downgrade to HOLD
  if (shortTermSignal.action === SignalAction.SELL && score >= 65) {
    return {
      action: SignalAction.HOLD,
      reason: `${shortTermSignal.reason} but strong fundamentals suggest holding (${score}/100)`,
      confidence: 0.65,
      enhancementDetails: {
        type: 'FUNDAMENTAL_PROTECTION',
        score,
        originalAction: SignalAction.SELL,
      },
    };
  }

  return null; // No enhancement
}

/**
 * Combine short-term and long-term signals
 *
 * @param {object} params - Parameters
 * @param {object} params.shortTermSignal - Short-term trading signal
 * @param {object} params.longTermContext - Long-term evaluation data
 * @param {object} params.riskParams - Optional risk parameters
 * @returns {object} Combined signal with action, reason, confidence
 */
export function combineTimeframes({ shortTermSignal, longTermContext, riskParams = {} }) {
  // Handle fallback/error context
  if (longTermContext.isFallback || longTermContext.error) {
    return {
      ...shortTermSignal,
      confidence: 0.6,
      longTermAvailable: false,
      fallbackReason: longTermContext.error || 'Using fallback context',
    };
  }

  // Handle stale cache
  if (longTermContext.isStale) {
    const cacheAgeHours = Math.round(longTermContext.cacheAge / (1000 * 60 * 60));
    console.warn(`Using stale long-term data (${cacheAgeHours}h old) for ${longTermContext.ticker}`);
  }

  const { action: stAction } = shortTermSignal;

  // Apply veto logic for BUY signals
  if (stAction === SignalAction.BUY || stAction === SignalAction.STRONG_BUY) {
    const veto = checkVeto(shortTermSignal, longTermContext, riskParams);
    if (veto) {
      return {
        ...veto,
        originalSignal: shortTermSignal,
        longTermContext: {
          score: longTermContext.score,
          blocks: longTermContext.blocks,
        },
        wasVetoed: true,
      };
    }
  }

  // Apply enhancement logic
  const enhancement = checkEnhancement(shortTermSignal, longTermContext);
  if (enhancement) {
    return {
      ...enhancement,
      originalSignal: shortTermSignal,
      longTermContext: {
        score: longTermContext.score,
        blocks: longTermContext.blocks,
      },
      wasEnhanced: true,
    };
  }

  // No veto or enhancement - pass through with adjusted confidence
  const confidence = calculateConfidence(longTermContext);

  return {
    action: shortTermSignal.action,
    reason: shortTermSignal.reason,
    confidence,
    originalSignal: shortTermSignal,
    longTermContext: {
      score: longTermContext.score,
      blocks: longTermContext.blocks,
    },
  };
}

/**
 * Get human-readable explanation of multi-timeframe decision
 *
 * @param {object} combinedSignal - Output from combineTimeframes()
 * @returns {string} Explanation text
 */
export function explainDecision(combinedSignal) {
  const parts = [];

  // Original signal
  parts.push(`Short-term: ${combinedSignal.originalSignal?.action || combinedSignal.action}`);

  // Long-term context
  if (combinedSignal.longTermContext) {
    const { score, blocks } = combinedSignal.longTermContext;
    parts.push(`Long-term score: ${score}/100`);
  }

  // Veto or enhancement
  if (combinedSignal.wasVetoed) {
    parts.push(`⛔ VETOED: ${combinedSignal.vetoDetails?.type || 'Unknown'}`);
  } else if (combinedSignal.wasEnhanced) {
    parts.push(`⬆️ ENHANCED: ${combinedSignal.enhancementDetails?.type || 'Unknown'}`);
  }

  // Final decision
  parts.push(`→ Final: ${combinedSignal.action} (${Math.round(combinedSignal.confidence * 100)}% confidence)`);

  return parts.join(' | ');
}

/**
 * Calculate position size adjustment based on confidence
 *
 * @param {number} baseQuantity - Base position size from risk engine
 * @param {number} confidence - Confidence score (0-1)
 * @param {object} options - Scaling options
 * @returns {number} Adjusted quantity
 */
export function adjustPositionSize(baseQuantity, confidence, options = {}) {
  const {
    minScale = 0.3,
    maxScale = 1.0,
    useLinearScaling = true,
  } = options;

  // Clamp confidence to valid range
  const clampedConfidence = Math.max(0, Math.min(1, confidence));

  // Linear scaling: confidence directly scales position
  const scaleFactor = minScale + (clampedConfidence * (maxScale - minScale));

  // Apply scaling
  const adjustedQty = Math.floor(baseQuantity * scaleFactor);

  return Math.max(0, adjustedQty);
}
