/**
 * Real-Time Market Ticker
 *
 * Scrolling ticker showing real-time market data
 */

import React, { useState, useEffect } from 'react';

export function RealTimeTicker({ symbols = [], priceData = {}, className = '' }) {
  const [tickerData, setTickerData] = useState([]);

  useEffect(() => {
    const data = symbols.map(symbol => ({
      symbol,
      price: priceData[symbol]?.price || 0,
      change: priceData[symbol]?.change || 0,
      changePercent: priceData[symbol]?.changePercent || 0,
    }));
    setTickerData(data);
  }, [symbols, priceData]);

  return (
    <div className={`bg-dark-100 border-y border-dark-200 overflow-hidden ${className}`}>
      <div className="flex animate-ticker">
        {/* Duplicate for seamless loop */}
        {[...tickerData, ...tickerData].map((item, index) => (
          <div
            key={index}
            className="flex items-center gap-2 px-6 py-2 whitespace-nowrap border-r border-dark-200"
          >
            <span className="font-bold text-white">{item.symbol}</span>
            <span className="font-mono text-sm text-gray-300">
              ${item.price.toFixed(2)}
            </span>
            <span
              className={`text-xs font-mono ${
                item.change >= 0 ? 'text-success-400' : 'text-danger-400'
              }`}
            >
              {item.change >= 0 ? '+' : ''}
              {item.changePercent.toFixed(2)}%
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PriceTicker({ symbol, price, change, changePercent, volume, high, low }) {
  const isPositive = change >= 0;

  return (
    <div className="bg-gradient-to-r from-dark-100 to-dark-50 rounded-xl p-6 border border-dark-200">
      <div className="flex items-start justify-between mb-4">
        <div>
          <div className="text-3xl font-bold text-white font-mono mb-1">
            ${price.toFixed(2)}
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`text-lg font-mono ${
                isPositive ? 'text-success-400' : 'text-danger-400'
              }`}
            >
              {isPositive ? '↑' : '↓'} {Math.abs(change).toFixed(2)}
            </span>
            <span
              className={`px-2 py-1 rounded-md text-sm font-semibold ${
                isPositive
                  ? 'bg-success-900/30 text-success-400'
                  : 'bg-danger-900/30 text-danger-400'
              }`}
            >
              {isPositive ? '+' : ''}
              {changePercent.toFixed(2)}%
            </span>
          </div>
        </div>
        <div className="text-right">
          <div className="text-4xl font-bold text-brand-400">{symbol}</div>
          <div className="text-xs text-gray-400 mt-1">Real-time</div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4 pt-4 border-t border-dark-200">
        <div>
          <div className="text-xs text-gray-400 mb-1">Volume</div>
          <div className="text-sm font-mono text-white">
            {volume?.toLocaleString() || '0'}
          </div>
        </div>
        <div>
          <div className="text-xs text-gray-400 mb-1">High</div>
          <div className="text-sm font-mono text-success-400">
            ${high?.toFixed(2) || '0.00'}
          </div>
        </div>
        <div>
          <div className="text-xs text-gray-400 mb-1">Low</div>
          <div className="text-sm font-mono text-danger-400">
            ${low?.toFixed(2) || '0.00'}
          </div>
        </div>
      </div>
    </div>
  );
}

// Add ticker animation to your global CSS or Tailwind config
const tickerStyles = `
@keyframes ticker {
  0% {
    transform: translateX(0%);
  }
  100% {
    transform: translateX(-50%);
  }
}

.animate-ticker {
  animation: ticker 30s linear infinite;
}

.animate-ticker:hover {
  animation-play-state: paused;
}
`;

export default RealTimeTicker;
