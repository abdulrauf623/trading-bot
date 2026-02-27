/**
 * Premium Trading Dashboard
 *
 * Professional-grade trading interface with:
 * - Real-time market data
 * - Interactive charts
 * - Portfolio management
 * - Order execution
 * - Analytics and insights
 * - Multi-timeframe analysis
 * - Risk management
 */

import React, { useState, useEffect, useRef } from 'react';
import { Card, CardHeader, CardTitle, CardContent, StatCard } from '../ui/Card';
import { Button, ButtonGroup, IconButton } from '../ui/Button';
import { Badge, SignalBadge, StatusBadge, PercentageBadge } from '../ui/Badge';
import { AdvancedTradingChart } from './AdvancedTradingChart';

export function PremiumTradingDashboard({
  mode,
  botState,
  portfolio,
  bars,
  signals,
  currentPrice,
  backtest,
  onStart,
  onStop,
  onPause,
  symbol,
  strategy,
  risk,
  activity = [],
}) {
  const [darkMode, setDarkMode] = useState(false);
  const [layout, setLayout] = useState('default'); // default, compact, expanded
  const [selectedPanel, setSelectedPanel] = useState('chart');

  // Real-time price change
  const [priceChange, setPriceChange] = useState({ value: 0, percentage: 0 });
  const prevPriceRef = useRef(currentPrice);

  useEffect(() => {
    if (prevPriceRef.current && currentPrice) {
      const change = currentPrice - prevPriceRef.current;
      const changePercentage = (change / prevPriceRef.current) * 100;
      setPriceChange({ value: change, percentage: changePercentage });
      prevPriceRef.current = currentPrice;
    }
  }, [currentPrice]);

  // Portfolio metrics
  const totalValue = portfolio.cash + portfolio.equity;
  const totalPnL = totalValue - (backtest?.metrics?.initialCapital || 100000);
  const totalPnLPct = (totalPnL / (backtest?.metrics?.initialCapital || 100000)) * 100;

  return (
    <div className={`min-h-screen ${darkMode ? 'dark' : ''}`}>
      <div className="bg-gradient-to-br from-gray-50 to-gray-100 dark:from-dark-50 dark:to-dark-100 min-h-screen">
        {/* Top Navigation Bar */}
        <nav className="bg-white dark:bg-dark-100 border-b border-gray-200 dark:border-dark-200 sticky top-0 z-50 backdrop-blur-lg bg-opacity-90">
          <div className="px-6 py-4">
            <div className="flex items-center justify-between">
              {/* Logo & Title */}
              <div className="flex items-center gap-4">
                <div className="text-2xl font-bold bg-gradient-to-r from-brand-600 to-brand-400 bg-clip-text text-transparent">
                  Nexus Trade
                </div>
                <StatusBadge status={botState} size="sm" />
              </div>

              {/* Quick Stats */}
              <div className="hidden lg:flex items-center gap-6 text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 dark:text-gray-400">Portfolio:</span>
                  <span className="font-bold font-mono">${totalValue.toLocaleString()}</span>
                  <PercentageBadge value={totalPnLPct} size="sm" />
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-gray-500 dark:text-gray-400">{symbol}:</span>
                  <span className="font-bold font-mono">${currentPrice?.toFixed(2)}</span>
                  {priceChange.value !== 0 && (
                    <span className={`text-xs ${priceChange.value >= 0 ? 'text-success-600' : 'text-danger-600'}`}>
                      {priceChange.value >= 0 ? '↑' : '↓'} {Math.abs(priceChange.percentage).toFixed(2)}%
                    </span>
                  )}
                </div>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-3">
                {botState === 'IDLE' || botState === 'STOPPED' ? (
                  <Button
                    variant="success"
                    size="sm"
                    onClick={onStart}
                    icon={<PlayIcon />}
                  >
                    Start Trading
                  </Button>
                ) : botState === 'RUNNING' ? (
                  <ButtonGroup>
                    <Button variant="warning" size="sm" onClick={onPause} icon={<PauseIcon />}>
                      Pause
                    </Button>
                    <Button variant="danger" size="sm" onClick={onStop} icon={<StopIcon />}>
                      Stop
                    </Button>
                  </ButtonGroup>
                ) : (
                  <ButtonGroup>
                    <Button variant="success" size="sm" onClick={onStart} icon={<PlayIcon />}>
                      Resume
                    </Button>
                    <Button variant="danger" size="sm" onClick={onStop} icon={<StopIcon />}>
                      Stop
                    </Button>
                  </ButtonGroup>
                )}

                <IconButton
                  icon={darkMode ? <SunIcon /> : <MoonIcon />}
                  onClick={() => setDarkMode(!darkMode)}
                  tooltip={darkMode ? 'Light Mode' : 'Dark Mode'}
                  variant="ghost"
                  size="sm"
                />
              </div>
            </div>
          </div>
        </nav>

        {/* Main Content */}
        <div className="p-6 grid grid-cols-12 gap-6">
          {/* Left Sidebar - Portfolio & Positions */}
          <div className="col-span-12 lg:col-span-3 space-y-6">
            {/* Portfolio Overview */}
            <Card variant="elevated" className="animate-slide-up">
              <CardHeader>
                <CardTitle size="sm">Portfolio Overview</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">Total Value</div>
                    <div className="text-2xl font-bold font-mono">${totalValue.toLocaleString()}</div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">Cash</div>
                      <div className="text-sm font-mono font-semibold">${portfolio.cash.toLocaleString()}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">Equity</div>
                      <div className="text-sm font-mono font-semibold">${portfolio.equity.toLocaleString()}</div>
                    </div>
                  </div>
                  <div className="pt-3 border-t border-gray-200 dark:border-dark-200">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-gray-500 dark:text-gray-400">Total P&L</span>
                      <PercentageBadge value={totalPnLPct} size="xs" />
                    </div>
                    <div className={`text-xl font-bold font-mono ${totalPnL >= 0 ? 'text-success-600' : 'text-danger-600'}`}>
                      {totalPnL >= 0 ? '+' : ''}${totalPnL.toLocaleString()}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Current Positions */}
            <Card variant="elevated" className="animate-slide-up" style={{ animationDelay: '100ms' }}>
              <CardHeader>
                <CardTitle size="sm">Open Positions</CardTitle>
              </CardHeader>
              <CardContent>
                {Object.keys(portfolio.positions).length === 0 ? (
                  <div className="text-center py-6 text-gray-500 dark:text-gray-400 text-sm">
                    No open positions
                  </div>
                ) : (
                  <div className="space-y-3">
                    {Object.entries(portfolio.positions).map(([sym, pos]) => (
                      <div key={sym} className="bg-gray-50 dark:bg-dark-50 rounded-lg p-3">
                        <div className="flex items-center justify-between mb-2">
                          <span className="font-bold">{sym}</span>
                          <Badge variant="primary" size="xs">{pos.qty} shares</Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-gray-500 dark:text-gray-400">Avg:</span>
                            <span className="ml-1 font-mono">${pos.avgPrice.toFixed(2)}</span>
                          </div>
                          <div>
                            <span className="text-gray-500 dark:text-gray-400">Current:</span>
                            <span className="ml-1 font-mono">${currentPrice?.toFixed(2)}</span>
                          </div>
                        </div>
                        {pos.unrealizedPnL !== undefined && (
                          <div className="mt-2 pt-2 border-t border-gray-200 dark:border-dark-200">
                            <div className="flex items-center justify-between">
                              <span className="text-xs text-gray-500">Unrealized P&L</span>
                              <span className={`text-xs font-bold ${pos.unrealizedPnL >= 0 ? 'text-success-600' : 'text-danger-600'}`}>
                                {pos.unrealizedPnL >= 0 ? '+' : ''}${pos.unrealizedPnL.toFixed(2)}
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Strategy Info */}
            <Card variant="elevated" className="animate-slide-up" style={{ animationDelay: '200ms' }}>
              <CardHeader>
                <CardTitle size="sm">Active Strategy</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">Strategy</div>
                    <Badge variant="primary">{strategy}</Badge>
                  </div>
                  <div>
                    <div className="text-xs text-gray-500 dark:text-gray-400 mb-1">Risk Parameters</div>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-gray-500">Max Risk:</span>
                        <span className="ml-1 font-mono">{risk.maxPositionPct}%</span>
                      </div>
                      <div>
                        <span className="text-gray-500">Stop Loss:</span>
                        <span className="ml-1 font-mono">{risk.stopLossPct}%</span>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Center - Charts & Analysis */}
          <div className="col-span-12 lg:col-span-6 space-y-6">
            {/* Performance Stats */}
            <div className="grid grid-cols-4 gap-4 animate-slide-up">
              <StatCard
                label="Total Return"
                value={`${(backtest?.metrics?.totalReturn * 100 || 0).toFixed(2)}%`}
                change={`${(backtest?.metrics?.totalReturn * 100 || 0).toFixed(2)}%`}
                changeType={backtest?.metrics?.totalReturn >= 0 ? 'positive' : 'negative'}
                icon="📈"
              />
              <StatCard
                label="Sharpe Ratio"
                value={backtest?.metrics?.sharpe?.toFixed(2) || '0.00'}
                subtitle="Risk-adjusted"
                icon="⚡"
              />
              <StatCard
                label="Win Rate"
                value={`${(backtest?.metrics?.winRate * 100 || 0).toFixed(1)}%`}
                subtitle={`${backtest?.metrics?.totalTrades || 0} trades`}
                icon="🎯"
              />
              <StatCard
                label="Max Drawdown"
                value={`${(backtest?.metrics?.maxDrawdown * 100 || 0).toFixed(2)}%`}
                changeType="negative"
                icon="📉"
              />
            </div>

            {/* Main Chart */}
            <Card variant="elevated" padding="none" className="animate-slide-up" style={{ animationDelay: '100ms' }}>
              <div className="p-4 border-b border-gray-200 dark:border-dark-200">
                <div className="flex items-center justify-between">
                  <CardTitle>{symbol} - {strategy}</CardTitle>
                  <ButtonGroup>
                    <Button variant="ghost" size="xs">1D</Button>
                    <Button variant="ghost" size="xs">1W</Button>
                    <Button variant="ghost" size="xs">1M</Button>
                    <Button variant="primary" size="xs">All</Button>
                  </ButtonGroup>
                </div>
              </div>
              <div className="p-4">
                <AdvancedTradingChart
                  data={bars}
                  signals={signals}
                  width={800}
                  height={450}
                  showVolume={true}
                  showGrid={true}
                />
              </div>
            </Card>

            {/* Equity Curve */}
            <Card variant="elevated" className="animate-slide-up" style={{ animationDelay: '200ms' }}>
              <CardHeader>
                <CardTitle size="sm">Equity Curve</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-48 flex items-center justify-center text-gray-500 dark:text-gray-400">
                  {/* Equity chart component would go here */}
                  Portfolio value over time visualization
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Sidebar - Activity & Orders */}
          <div className="col-span-12 lg:col-span-3 space-y-6">
            {/* Recent Signals */}
            <Card variant="elevated" className="animate-slide-up">
              <CardHeader>
                <CardTitle size="sm">Recent Signals</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {signals.slice(-5).reverse().map((signal, idx) => (
                    <div key={idx} className="flex items-center justify-between py-2 border-b border-gray-100 dark:border-dark-100 last:border-0">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <SignalBadge signal={signal.action} size="xs" showIcon={false} />
                          <span className="text-xs text-gray-500">{new Date(signal.time).toLocaleTimeString()}</span>
                        </div>
                        <div className="text-xs text-gray-600 dark:text-gray-400 truncate">
                          {signal.reason}
                        </div>
                      </div>
                      <div className="text-xs font-mono font-semibold ml-2">
                        ${signal.price.toFixed(2)}
                      </div>
                    </div>
                  ))}
                  {signals.length === 0 && (
                    <div className="text-center py-6 text-gray-500 dark:text-gray-400 text-sm">
                      No signals yet
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Activity Feed */}
            <Card variant="elevated" className="animate-slide-up" style={{ animationDelay: '100ms' }}>
              <CardHeader>
                <CardTitle size="sm">Activity Feed</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2 max-h-80 overflow-y-auto">
                  {activity.slice(-10).reverse().map((item, idx) => (
                    <div key={idx} className="flex items-start gap-2 py-2 border-b border-gray-100 dark:border-dark-100 last:border-0">
                      <div className={`w-2 h-2 rounded-full mt-1.5 flex-shrink-0 ${
                        item.type === 'success' ? 'bg-success-500' :
                        item.type === 'error' ? 'bg-danger-500' :
                        item.type === 'warning' ? 'bg-warning-500' :
                        'bg-brand-500'
                      }`} />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-gray-900 dark:text-gray-100 break-words">
                          {item.msg}
                        </div>
                        <div className="text-xxs text-gray-500 dark:text-gray-400 mt-0.5">
                          {new Date(item.timestamp).toLocaleTimeString()}
                        </div>
                      </div>
                    </div>
                  ))}
                  {activity.length === 0 && (
                    <div className="text-center py-6 text-gray-500 dark:text-gray-400 text-sm">
                      No activity yet
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Quick Actions */}
            <Card variant="elevated" className="animate-slide-up" style={{ animationDelay: '200ms' }}>
              <CardHeader>
                <CardTitle size="sm">Quick Actions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <Button variant="outline" size="sm" fullWidth>
                  Run Backtest
                </Button>
                <Button variant="outline" size="sm" fullWidth>
                  Optimize Portfolio
                </Button>
                <Button variant="outline" size="sm" fullWidth>
                  Monte Carlo Simulation
                </Button>
                <Button variant="outline" size="sm" fullWidth>
                  Export Data
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

// Icon Components
const PlayIcon = () => (
  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
    <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
  </svg>
);

const PauseIcon = () => (
  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
    <path d="M5.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75A.75.75 0 007.25 3h-1.5zM12.75 3a.75.75 0 00-.75.75v12.5c0 .414.336.75.75.75h1.5a.75.75 0 00.75-.75V3.75a.75.75 0 00-.75-.75h-1.5z" />
  </svg>
);

const StopIcon = () => (
  <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
    <path d="M5.25 3A2.25 2.25 0 003 5.25v9.5A2.25 2.25 0 005.25 17h9.5A2.25 2.25 0 0017 14.75v-9.5A2.25 2.25 0 0014.75 3h-9.5z" />
  </svg>
);

const SunIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364 6.364l-.707-.707M6.343 6.343l-.707-.707m12.728 0l-.707.707M6.343 17.657l-.707.707M16 12a4 4 0 11-8 0 4 4 0 018 0z" />
  </svg>
);

const MoonIcon = () => (
  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
  </svg>
);

export default PremiumTradingDashboard;
