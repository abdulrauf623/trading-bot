/**
 * Multi-Timeframe Analysis Panel
 *
 * Displays combined short-term and long-term analysis with 3-column layout:
 * 1. Short-Term Technical Analysis
 * 2. Long-Term Fundamental Scores
 * 3. Combined Decision with explanation
 */

import React from 'react';

/**
 * Action badge with color coding
 */
function ActionBadge({ action, confidence }) {
  const colors = {
    STRONG_BUY: 'bg-green-600 text-white',
    BUY: 'bg-green-500 text-white',
    HOLD: 'bg-gray-400 text-white',
    SELL: 'bg-red-500 text-white',
    STRONG_SELL: 'bg-red-600 text-white',
  };

  const color = colors[action] || 'bg-gray-300';

  return (
    <div className="flex items-center gap-2">
      <span className={`px-3 py-1 rounded-md font-semibold text-sm ${color}`}>
        {action}
      </span>
      {confidence !== undefined && (
        <span className="text-sm text-gray-600">
          {Math.round(confidence * 100)}% confidence
        </span>
      )}
    </div>
  );
}

/**
 * Circular score gauge
 */
function ScoreGauge({ score, label }) {
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;

  // Color based on score
  let color = '#ef4444'; // red
  if (score >= 70) color = '#22c55e'; // green
  else if (score >= 50) color = '#eab308'; // yellow

  return (
    <div className="flex flex-col items-center">
      <svg width="100" height="100" className="transform -rotate-90">
        {/* Background circle */}
        <circle
          cx="50"
          cy="50"
          r={radius}
          stroke="#e5e7eb"
          strokeWidth="8"
          fill="none"
        />
        {/* Score circle */}
        <circle
          cx="50"
          cy="50"
          r={radius}
          stroke={color}
          strokeWidth="8"
          fill="none"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
        />
        {/* Score text */}
        <text
          x="50"
          y="50"
          textAnchor="middle"
          dy=".3em"
          className="text-2xl font-bold transform rotate-90"
          fill="#1f2937"
          transform="rotate(90 50 50)"
        >
          {score}
        </text>
      </svg>
      <span className="text-sm text-gray-600 mt-1">{label}</span>
    </div>
  );
}

/**
 * Block score bar
 */
function BlockScoreBar({ label, score, icon }) {
  let barColor = 'bg-red-500';
  if (score >= 70) barColor = 'bg-green-500';
  else if (score >= 50) barColor = 'bg-yellow-500';

  return (
    <div className="flex items-center gap-3">
      <span className="text-xl w-6">{icon}</span>
      <div className="flex-1">
        <div className="flex justify-between text-sm mb-1">
          <span className="font-medium text-gray-700">{label}</span>
          <span className="text-gray-600">{score}/100</span>
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div
            className={`${barColor} h-2 rounded-full transition-all duration-300`}
            style={{ width: `${score}%` }}
          />
        </div>
      </div>
    </div>
  );
}

/**
 * News item with sentiment tag
 */
function NewsItem({ item, type }) {
  const isRed = type === 'red';
  const bgColor = isRed ? 'bg-red-50 border-red-200' : 'bg-green-50 border-green-200';
  const iconColor = isRed ? 'text-red-600' : 'text-green-600';
  const icon = isRed ? '⚠️' : '✅';

  return (
    <div className={`border ${bgColor} rounded-lg p-3 text-sm`}>
      <div className="flex items-start gap-2">
        <span className={iconColor}>{icon}</span>
        <div className="flex-1">
          <p className="font-medium text-gray-800">{item.title || item.headline}</p>
          {item.summary && (
            <p className="text-gray-600 mt-1 text-xs">{item.summary.slice(0, 100)}...</p>
          )}
          {item.tags && (
            <div className="flex gap-1 mt-2 flex-wrap">
              {item.tags.slice(0, 3).map((tag, i) => (
                <span key={i} className="px-2 py-0.5 bg-white rounded-full text-xs text-gray-600 border">
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * Main Multi-Timeframe Panel
 */
export function MultiTimeframePanel({ signal, longTermContext, isLoading }) {
  if (isLoading) {
    return (
      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-3 text-gray-600">Loading multi-timeframe analysis...</span>
        </div>
      </div>
    );
  }

  if (!signal || !longTermContext) {
    return (
      <div className="bg-white rounded-lg shadow-md p-6">
        <p className="text-gray-500 text-center">No multi-timeframe data available</p>
      </div>
    );
  }

  const { originalSignal, action, reason, confidence, wasVetoed, wasEnhanced } = signal;
  const { score, blocks, redFlags = [], greenFlags = [] } = longTermContext;

  return (
    <div className="bg-white rounded-lg shadow-md p-6">
      <h2 className="text-xl font-bold text-gray-800 mb-6">
        Multi-Timeframe Analysis
      </h2>

      {/* 3-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
        {/* Column 1: Short-Term */}
        <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
          <h3 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
            <span className="text-xl">📈</span>
            Short-Term Technical
          </h3>

          <div className="space-y-3">
            <ActionBadge action={originalSignal?.action || action} />

            <div className="text-sm">
              <p className="text-gray-600 mb-1">Reason:</p>
              <p className="font-medium text-gray-800">{originalSignal?.reason || reason}</p>
            </div>

            {originalSignal?.indicators && (
              <div className="mt-3 pt-3 border-t border-blue-200">
                <p className="text-xs text-gray-600 mb-2">Key Indicators:</p>
                {Object.entries(originalSignal.indicators).map(([key, value]) => (
                  <div key={key} className="flex justify-between text-xs">
                    <span className="text-gray-600">{key}:</span>
                    <span className="font-medium">{value}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Column 2: Long-Term */}
        <div className="bg-purple-50 rounded-lg p-4 border border-purple-200">
          <h3 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
            <span className="text-xl">🏢</span>
            Long-Term Fundamental
          </h3>

          <div className="flex justify-center mb-4">
            <ScoreGauge score={score} label="Overall Score" />
          </div>

          <div className="space-y-3">
            <BlockScoreBar label="Financial Health" score={blocks.financial} icon="💰" />
            <BlockScoreBar label="Valuation" score={blocks.valuation} icon="💵" />
            <BlockScoreBar label="Growth Potential" score={blocks.growth} icon="📊" />
            <BlockScoreBar label="Quality Metrics" score={blocks.quality} icon="⭐" />
          </div>

          {longTermContext.lastUpdated && (
            <p className="text-xs text-gray-500 mt-3 text-center">
              Updated: {new Date(longTermContext.lastUpdated).toLocaleTimeString()}
            </p>
          )}
        </div>

        {/* Column 3: Combined Decision */}
        <div className="bg-yellow-50 rounded-lg p-4 border border-yellow-200">
          <h3 className="font-semibold text-gray-800 mb-3 flex items-center gap-2">
            <span className="text-xl">🎯</span>
            Combined Decision
          </h3>

          <div className="space-y-3">
            <ActionBadge action={action} confidence={confidence} />

            <div className="text-sm">
              <p className="text-gray-600 mb-1">Final Reason:</p>
              <p className="font-medium text-gray-800">{reason}</p>
            </div>

            {wasVetoed && (
              <div className="bg-red-100 border border-red-300 rounded-lg p-3 mt-3">
                <p className="text-sm font-semibold text-red-800 flex items-center gap-2">
                  <span>⛔</span>
                  Trade Vetoed
                </p>
                <p className="text-xs text-red-700 mt-1">
                  {signal.vetoDetails?.type}: {signal.vetoDetails?.count || ''} issues detected
                </p>
              </div>
            )}

            {wasEnhanced && (
              <div className="bg-green-100 border border-green-300 rounded-lg p-3 mt-3">
                <p className="text-sm font-semibold text-green-800 flex items-center gap-2">
                  <span>⬆️</span>
                  Signal Enhanced
                </p>
                <p className="text-xs text-green-700 mt-1">
                  {signal.enhancementDetails?.type}
                </p>
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-yellow-200">
              <p className="text-xs text-gray-600 mb-2">Position Sizing:</p>
              <div className="flex items-center gap-2">
                <div className="flex-1 bg-gray-200 rounded-full h-3">
                  <div
                    className="bg-yellow-500 h-3 rounded-full"
                    style={{ width: `${confidence * 100}%` }}
                  />
                </div>
                <span className="text-sm font-semibold">{Math.round(confidence * 100)}%</span>
              </div>
              <p className="text-xs text-gray-500 mt-1">
                Position size will be scaled by confidence
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* News Timeline */}
      {(redFlags.length > 0 || greenFlags.length > 0) && (
        <div className="border-t border-gray-200 pt-6">
          <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
            <span className="text-xl">📰</span>
            Recent News Context
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Red Flags */}
            {redFlags.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-red-700 mb-2">
                  ⚠️ Red Flags ({redFlags.length})
                </h4>
                <div className="space-y-2">
                  {redFlags.slice(0, 3).map((item, i) => (
                    <NewsItem key={i} item={item} type="red" />
                  ))}
                </div>
              </div>
            )}

            {/* Green Flags */}
            {greenFlags.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-green-700 mb-2">
                  ✅ Green Flags ({greenFlags.length})
                </h4>
                <div className="space-y-2">
                  {greenFlags.slice(0, 3).map((item, i) => (
                    <NewsItem key={i} item={item} type="green" />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Debug Info (optional) */}
      {signal.isStale && (
        <div className="mt-4 bg-yellow-50 border border-yellow-200 rounded-lg p-3">
          <p className="text-sm text-yellow-800">
            ⚠️ Using cached long-term data (may be stale)
          </p>
        </div>
      )}

      {signal.multiTimeframeError && (
        <div className="mt-4 bg-red-50 border border-red-200 rounded-lg p-3">
          <p className="text-sm text-red-800">
            ⚠️ Multi-timeframe analysis error: {signal.multiTimeframeError}
          </p>
        </div>
      )}
    </div>
  );
}

export default MultiTimeframePanel;
