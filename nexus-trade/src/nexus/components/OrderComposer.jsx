/**
 * Order Composer Component
 *
 * Visual interface for building advanced orders:
 * - Bracket orders with stop-loss and take-profit
 * - Visual price ladder showing entry, stop, and target
 * - Risk/reward ratio calculator
 */

import React, { useState, useEffect } from 'react';

export function OrderComposer({ symbol, currentPrice, onSubmit, onCancel }) {
  const [orderType, setOrderType] = useState('BRACKET');
  const [side, setSide] = useState('BUY');
  const [qty, setQty] = useState(100);

  // Entry
  const [entryType, setEntryType] = useState('MARKET');
  const [entryPrice, setEntryPrice] = useState(currentPrice);

  // Stop Loss
  const [stopLossType, setStopLossType] = useState('PERCENTAGE');
  const [stopLossPct, setStopLossPct] = useState(5);
  const [stopLossPrice, setStopLossPrice] = useState(currentPrice * 0.95);

  // Take Profit
  const [takeProfitPct, setTakeProfitPct] = useState(10);
  const [takeProfitPrice, setTakeProfitPrice] = useState(currentPrice * 1.10);

  // Update prices when inputs change
  useEffect(() => {
    const entry = entryType === 'MARKET' ? currentPrice : entryPrice;

    if (stopLossType === 'PERCENTAGE') {
      const multiplier = side === 'BUY' ? 1 : -1;
      setStopLossPrice(entry * (1 - (multiplier * stopLossPct / 100)));
    }

    const multiplier = side === 'BUY' ? 1 : -1;
    setTakeProfitPrice(entry * (1 + (multiplier * takeProfitPct / 100)));
  }, [entryType, entryPrice, stopLossPct, takeProfitPct, side, currentPrice, stopLossType]);

  // Calculate risk/reward ratio
  const entry = entryType === 'MARKET' ? currentPrice : entryPrice;
  const risk = Math.abs(entry - stopLossPrice);
  const reward = Math.abs(takeProfitPrice - entry);
  const rrRatio = risk > 0 ? reward / risk : 0;

  // Calculate potential P&L
  const potentialLoss = -risk * qty;
  const potentialProfit = reward * qty;

  // Handle submit
  const handleSubmit = () => {
    const order = {
      symbol,
      qty,
      side,
      entry: {
        type: entryType,
        price: entryType === 'LIMIT' ? entryPrice : undefined,
      },
      stopLoss: {
        stopPrice: stopLossPrice,
      },
      takeProfit: {
        limitPrice: takeProfitPrice,
      },
    };

    onSubmit(order);
  };

  // Price ladder visualization
  const prices = [takeProfitPrice, entry, stopLossPrice].sort((a, b) => b - a);
  const priceRange = prices[0] - prices[2];
  const getPosition = (price) => {
    return ((prices[0] - price) / priceRange) * 100;
  };

  return (
    <div className="bg-white rounded-lg shadow-lg p-6 max-w-2xl">
      <h2 className="text-2xl font-bold mb-6 text-gray-800">Order Composer</h2>

      {/* Order Type Tabs */}
      <div className="flex gap-2 mb-6">
        <button
          className={`px-4 py-2 rounded-md font-medium ${
            orderType === 'BRACKET'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
          onClick={() => setOrderType('BRACKET')}
        >
          Bracket Order
        </button>
        <button
          className={`px-4 py-2 rounded-md font-medium ${
            orderType === 'OCO'
              ? 'bg-blue-600 text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
          onClick={() => setOrderType('OCO')}
        >
          OCO Order
        </button>
      </div>

      {/* Main Form */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Left Column: Inputs */}
        <div className="space-y-4">
          {/* Symbol & Side */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Symbol</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={symbol}
                disabled
                className="flex-1 px-3 py-2 border border-gray-300 rounded-md bg-gray-50"
              />
              <button
                className={`px-4 py-2 rounded-md font-medium ${
                  side === 'BUY'
                    ? 'bg-green-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
                onClick={() => setSide('BUY')}
              >
                BUY
              </button>
              <button
                className={`px-4 py-2 rounded-md font-medium ${
                  side === 'SELL'
                    ? 'bg-red-600 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
                onClick={() => setSide('SELL')}
              >
                SELL
              </button>
            </div>
          </div>

          {/* Quantity */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Quantity</label>
            <input
              type="number"
              value={qty}
              onChange={(e) => setQty(Number(e.target.value))}
              className="w-full px-3 py-2 border border-gray-300 rounded-md"
              min="1"
            />
          </div>

          {/* Entry */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Entry Order</label>
            <div className="flex gap-2 mb-2">
              <button
                className={`flex-1 px-3 py-2 rounded-md font-medium ${
                  entryType === 'MARKET'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700'
                }`}
                onClick={() => setEntryType('MARKET')}
              >
                Market
              </button>
              <button
                className={`flex-1 px-3 py-2 rounded-md font-medium ${
                  entryType === 'LIMIT'
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-700'
                }`}
                onClick={() => setEntryType('LIMIT')}
              >
                Limit
              </button>
            </div>
            {entryType === 'LIMIT' && (
              <input
                type="number"
                value={entryPrice}
                onChange={(e) => setEntryPrice(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                step="0.01"
              />
            )}
          </div>

          {/* Stop Loss */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Stop Loss</label>
            <div className="flex gap-2 mb-2">
              <button
                className={`flex-1 px-3 py-2 text-sm rounded-md font-medium ${
                  stopLossType === 'PERCENTAGE'
                    ? 'bg-red-600 text-white'
                    : 'bg-gray-100 text-gray-700'
                }`}
                onClick={() => setStopLossType('PERCENTAGE')}
              >
                Percentage
              </button>
              <button
                className={`flex-1 px-3 py-2 text-sm rounded-md font-medium ${
                  stopLossType === 'PRICE'
                    ? 'bg-red-600 text-white'
                    : 'bg-gray-100 text-gray-700'
                }`}
                onClick={() => setStopLossType('PRICE')}
              >
                Price
              </button>
            </div>
            {stopLossType === 'PERCENTAGE' ? (
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={stopLossPct}
                  onChange={(e) => setStopLossPct(Number(e.target.value))}
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-md"
                  step="0.1"
                  min="0.1"
                />
                <span className="text-sm text-gray-600">%</span>
              </div>
            ) : (
              <input
                type="number"
                value={stopLossPrice}
                onChange={(e) => setStopLossPrice(Number(e.target.value))}
                className="w-full px-3 py-2 border border-gray-300 rounded-md"
                step="0.01"
              />
            )}
            <div className="text-xs text-gray-500 mt-1">
              Stop at: ${stopLossPrice.toFixed(2)}
            </div>
          </div>

          {/* Take Profit */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Take Profit</label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                value={takeProfitPct}
                onChange={(e) => setTakeProfitPct(Number(e.target.value))}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-md"
                step="0.1"
                min="0.1"
              />
              <span className="text-sm text-gray-600">%</span>
            </div>
            <div className="text-xs text-gray-500 mt-1">
              Target: ${takeProfitPrice.toFixed(2)}
            </div>
          </div>
        </div>

        {/* Right Column: Visualization */}
        <div className="space-y-4">
          {/* Price Ladder */}
          <div className="bg-gray-50 rounded-lg p-4 border border-gray-200">
            <h4 className="font-semibold text-gray-800 mb-3">Price Ladder</h4>
            <div className="relative h-64">
              {/* Take Profit Line */}
              <div
                className="absolute w-full flex items-center"
                style={{ top: `${getPosition(takeProfitPrice)}%` }}
              >
                <div className="w-2 h-2 bg-green-600 rounded-full"></div>
                <div className="flex-1 border-t-2 border-green-600 border-dashed"></div>
                <span className="text-xs font-medium text-green-700 ml-2">
                  Target ${takeProfitPrice.toFixed(2)}
                </span>
              </div>

              {/* Entry Line */}
              <div
                className="absolute w-full flex items-center"
                style={{ top: `${getPosition(entry)}%` }}
              >
                <div className="w-2 h-2 bg-blue-600 rounded-full"></div>
                <div className="flex-1 border-t-2 border-blue-600"></div>
                <span className="text-xs font-medium text-blue-700 ml-2">
                  Entry ${entry.toFixed(2)}
                </span>
              </div>

              {/* Stop Loss Line */}
              <div
                className="absolute w-full flex items-center"
                style={{ top: `${getPosition(stopLossPrice)}%` }}
              >
                <div className="w-2 h-2 bg-red-600 rounded-full"></div>
                <div className="flex-1 border-t-2 border-red-600 border-dashed"></div>
                <span className="text-xs font-medium text-red-700 ml-2">
                  Stop ${stopLossPrice.toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          {/* Risk/Reward Stats */}
          <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
            <h4 className="font-semibold text-gray-800 mb-3">Risk/Reward Analysis</h4>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-600">Risk per Share:</span>
                <span className="font-mono font-semibold text-red-700">
                  ${risk.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-600">Reward per Share:</span>
                <span className="font-mono font-semibold text-green-700">
                  ${reward.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between pt-2 border-t border-blue-200">
                <span className="font-medium">R/R Ratio:</span>
                <span className="font-mono font-bold text-blue-700">
                  1:{rrRatio.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-red-700">Max Loss:</span>
                <span className="font-mono font-semibold text-red-700">
                  ${potentialLoss.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-green-700">Max Profit:</span>
                <span className="font-mono font-semibold text-green-700">
                  ${potentialProfit.toFixed(2)}
                </span>
              </div>
            </div>

            {rrRatio < 1 && (
              <div className="mt-3 p-2 bg-yellow-100 border border-yellow-300 rounded text-xs text-yellow-800">
                ⚠️ Risk/reward ratio is unfavorable. Consider adjusting targets.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex justify-end gap-3 mt-6 pt-6 border-t border-gray-200">
        <button
          onClick={onCancel}
          className="px-6 py-2 border border-gray-300 rounded-md text-gray-700 font-medium hover:bg-gray-50"
        >
          Cancel
        </button>
        <button
          onClick={handleSubmit}
          className={`px-6 py-2 rounded-md font-medium ${
            side === 'BUY'
              ? 'bg-green-600 hover:bg-green-700 text-white'
              : 'bg-red-600 hover:bg-red-700 text-white'
          }`}
        >
          Place {side} Bracket Order
        </button>
      </div>
    </div>
  );
}

export default OrderComposer;
