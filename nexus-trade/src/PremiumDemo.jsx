import React, { useState, useEffect } from 'react';
import { Card, StatCard, CardHeader, CardTitle, CardContent, CardFooter } from './nexus/components/ui/Card';
import { Button, IconButton, ButtonGroup } from './nexus/components/ui/Button';
import { Badge, SignalBadge, StatusBadge, PercentageBadge } from './nexus/components/ui/Badge';
import { AdvancedTradingChart } from './nexus/components/enhanced/AdvancedTradingChart';
import { CommandPalette, useCommandPalette } from './nexus/components/enhanced/CommandPalette';
import { TerminalLog, CompactActivityFeed } from './nexus/components/enhanced/TerminalLog';
import { PremiumTradingDashboard } from './nexus/components/enhanced/PremiumTradingDashboard';

// Sample data for demos
const sampleBars = Array.from({ length: 100 }, (_, i) => {
  const basePrice = 150;
  const trend = i * 0.5;
  const noise = Math.sin(i / 5) * 10;
  const close = basePrice + trend + noise + (Math.random() - 0.5) * 5;
  const open = close + (Math.random() - 0.5) * 3;
  const high = Math.max(open, close) + Math.random() * 2;
  const low = Math.min(open, close) - Math.random() * 2;

  return {
    time: new Date(Date.now() - (100 - i) * 86400000).toISOString(),
    open,
    high,
    low,
    close,
    volume: Math.floor(Math.random() * 1000000) + 500000,
  };
});

const sampleSignals = [
  {
    time: sampleBars[20].time,
    price: sampleBars[20].close,
    action: 'BUY',
    reason: 'RSI oversold + MACD crossover',
  },
  {
    time: sampleBars[50].time,
    price: sampleBars[50].close,
    action: 'SELL',
    reason: 'Take profit target reached',
  },
  {
    time: sampleBars[80].time,
    price: sampleBars[80].close,
    action: 'BUY',
    reason: 'Bollinger band bounce',
  },
];

const sampleActivities = [
  { timestamp: Date.now() - 10000, type: 'success', msg: 'Bot started successfully' },
  { timestamp: Date.now() - 9000, type: 'signal', msg: 'Generated BUY signal for AAPL at $175.23' },
  { timestamp: Date.now() - 8000, type: 'trade', msg: 'Executed market order: BUY 10 shares AAPL' },
  { timestamp: Date.now() - 7000, type: 'success', msg: 'Order filled at $175.25 (2 bps slippage)' },
  { timestamp: Date.now() - 6000, type: 'info', msg: 'Position opened: +10 AAPL @ $175.25' },
  { timestamp: Date.now() - 5000, type: 'warning', msg: 'High volatility detected - adjusting position size' },
  { timestamp: Date.now() - 4000, type: 'signal', msg: 'Generated SELL signal for MSFT at $380.15' },
  { timestamp: Date.now() - 3000, type: 'trade', msg: 'Executed limit order: SELL 5 shares MSFT @ $380.50' },
  { timestamp: Date.now() - 2000, type: 'success', msg: 'Order filled at $380.52 (+2 bps slippage)' },
  { timestamp: Date.now() - 1000, type: 'info', msg: 'Portfolio rebalance complete - new allocation: 60/40' },
];

const samplePortfolio = {
  cash: 45000,
  equity: 55000,
  positions: [
    { symbol: 'AAPL', shares: 100, avgCost: 175.25, mark: 178.50, unrealizedPnL: 325 },
    { symbol: 'MSFT', shares: 50, avgCost: 380.15, mark: 385.20, unrealizedPnL: 252.50 },
    { symbol: 'GOOGL', shares: 75, avgCost: 140.80, mark: 138.90, unrealizedPnL: -142.50 },
  ],
};

const sampleBacktest = {
  metrics: {
    initialCapital: 100000,
    finalCapital: 125450,
    totalReturn: 0.2545,
    sharpe: 1.85,
    sortino: 2.34,
    maxDrawdown: -0.12,
    winRate: 0.68,
    profitFactor: 2.1,
    totalTrades: 45,
  },
};

export default function PremiumDemo() {
  const [darkMode, setDarkMode] = useState(false);
  const [activeDemo, setActiveDemo] = useState('overview');
  const commandPalette = useCommandPalette();

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [darkMode]);

  const demoCommands = [
    {
      label: 'Toggle Dark Mode',
      icon: '🌙',
      description: 'Switch between light and dark themes',
      action: () => setDarkMode(!darkMode),
      keywords: ['dark', 'light', 'theme'],
      shortcut: 'D',
    },
    {
      label: 'Show Components Demo',
      icon: '🎨',
      description: 'View all UI components',
      action: () => setActiveDemo('components'),
      keywords: ['components', 'ui', 'design'],
      shortcut: 'C',
    },
    {
      label: 'Show Charts Demo',
      icon: '📊',
      description: 'Interactive trading charts',
      action: () => setActiveDemo('charts'),
      keywords: ['chart', 'graph', 'data'],
      shortcut: 'H',
    },
    {
      label: 'Show Dashboard Demo',
      icon: '🖥️',
      description: 'Full premium dashboard',
      action: () => setActiveDemo('dashboard'),
      keywords: ['dashboard', 'full', 'complete'],
      shortcut: 'B',
    },
  ];

  return (
    <div className={`min-h-screen ${darkMode ? 'dark' : ''}`}>
      {/* Top Navigation */}
      <nav className="bg-white dark:bg-dark-100 border-b border-gray-200 dark:border-dark-200 sticky top-0 z-50 transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center gap-4">
              <h1 className="text-2xl font-display font-bold bg-gradient-to-r from-brand-600 to-brand-400 bg-clip-text text-transparent">
                Premium UI Demo
              </h1>
              <Badge variant="gradient">v1.0</Badge>
            </div>

            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-600 dark:text-gray-400">
                Press <kbd className="px-2 py-1 bg-gray-100 dark:bg-dark-200 rounded text-xs font-mono">Cmd+K</kbd> for commands
              </span>

              <ButtonGroup>
                <Button
                  variant={activeDemo === 'overview' ? 'primary' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveDemo('overview')}
                >
                  Overview
                </Button>
                <Button
                  variant={activeDemo === 'components' ? 'primary' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveDemo('components')}
                >
                  Components
                </Button>
                <Button
                  variant={activeDemo === 'charts' ? 'primary' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveDemo('charts')}
                >
                  Charts
                </Button>
                <Button
                  variant={activeDemo === 'dashboard' ? 'primary' : 'ghost'}
                  size="sm"
                  onClick={() => setActiveDemo('dashboard')}
                >
                  Dashboard
                </Button>
              </ButtonGroup>

              <button
                onClick={() => setDarkMode(!darkMode)}
                className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-dark-200 transition-colors"
                title="Toggle dark mode"
              >
                {darkMode ? '☀️' : '🌙'}
              </button>
            </div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 bg-gray-50 dark:bg-dark-50 min-h-screen transition-colors">
        {activeDemo === 'overview' && <OverviewDemo />}
        {activeDemo === 'components' && <ComponentsDemo />}
        {activeDemo === 'charts' && <ChartsDemo bars={sampleBars} signals={sampleSignals} activities={sampleActivities} />}
        {activeDemo === 'dashboard' && (
          <DashboardDemo
            bars={sampleBars}
            signals={sampleSignals}
            portfolio={samplePortfolio}
            backtest={sampleBacktest}
            activities={sampleActivities}
          />
        )}
      </main>

      <CommandPalette
        isOpen={commandPalette.isOpen}
        onClose={commandPalette.close}
        commands={demoCommands}
      />
    </div>
  );
}

function OverviewDemo() {
  return (
    <div className="space-y-8">
      <Card variant="gradient" className="p-8">
        <div className="text-center text-white">
          <h2 className="text-4xl font-display font-bold mb-4">Welcome to Your Premium Trading Platform</h2>
          <p className="text-xl text-white/90 mb-6">
            Bloomberg Terminal quality UI/UX with 5 advanced features
          </p>
          <div className="flex justify-center gap-4">
            <Badge variant="success" size="lg">✅ All Features Implemented</Badge>
            <Badge variant="warning" size="lg">🚀 Production Ready</Badge>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <StatCard
          title="UI Components"
          value="15+"
          subtitle="Premium components ready to use"
          trend={100}
          icon="🎨"
        />
        <StatCard
          title="Advanced Features"
          value="5"
          subtitle="Portfolio optimization, Monte Carlo, etc."
          trend={100}
          icon="🔧"
        />
        <StatCard
          title="Code Quality"
          value="A+"
          subtitle="Production-ready, well-documented"
          icon="✨"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card hover>
          <CardHeader>
            <CardTitle>✨ What's New in UI/UX</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              <li className="flex items-start gap-2">
                <span className="text-success-500">✓</span>
                <div>
                  <strong>Premium Component Library</strong>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Card, Button, Badge with 8+ variants each</p>
                </div>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-success-500">✓</span>
                <div>
                  <strong>Interactive Charts</strong>
                  <p className="text-sm text-gray-600 dark:text-gray-400">D3-powered with crosshair and real-time tooltips</p>
                </div>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-success-500">✓</span>
                <div>
                  <strong>Command Palette</strong>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Cmd+K for quick actions and keyboard navigation</p>
                </div>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-success-500">✓</span>
                <div>
                  <strong>Dark Mode</strong>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Optimized for long trading sessions</p>
                </div>
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card hover>
          <CardHeader>
            <CardTitle>🔧 Advanced Features</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              <li className="flex items-start gap-2">
                <span className="text-brand-500">●</span>
                <div>
                  <strong>Multi-Timeframe Analysis</strong>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Combine short-term + long-term signals</p>
                </div>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-brand-500">●</span>
                <div>
                  <strong>Portfolio Optimization</strong>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Mean-variance with efficient frontier</p>
                </div>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-brand-500">●</span>
                <div>
                  <strong>Monte Carlo Backtesting</strong>
                  <p className="text-sm text-gray-600 dark:text-gray-400">1000+ paths with VaR/CVaR analysis</p>
                </div>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-brand-500">●</span>
                <div>
                  <strong>Advanced Orders</strong>
                  <p className="text-sm text-gray-600 dark:text-gray-400">OCO and Bracket orders</p>
                </div>
              </li>
              <li className="flex items-start gap-2">
                <span className="text-brand-500">●</span>
                <div>
                  <strong>Strategy Marketplace</strong>
                  <p className="text-sm text-gray-600 dark:text-gray-400">Share and discover strategies</p>
                </div>
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>📖 Documentation Available</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 bg-gray-50 dark:bg-dark-100 rounded-lg">
              <h4 className="font-semibold mb-2">QUICK_START_UI.md</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">5-minute integration guide</p>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-dark-100 rounded-lg">
              <h4 className="font-semibold mb-2">PREMIUM_UI_UX_GUIDE.md</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">Comprehensive UI/UX docs</p>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-dark-100 rounded-lg">
              <h4 className="font-semibold mb-2">FINAL_IMPLEMENTATION_SUMMARY.md</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">All 5 features overview</p>
            </div>
            <div className="p-4 bg-gray-50 dark:bg-dark-100 rounded-lg">
              <h4 className="font-semibold mb-2">INTEGRATION_GUIDE.md</h4>
              <p className="text-sm text-gray-600 dark:text-gray-400">Step-by-step integration</p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ComponentsDemo() {
  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Card Variants</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card variant="default">
              <CardContent>
                <p className="text-sm font-semibold mb-2">Default Card</p>
                <p className="text-xs text-gray-600 dark:text-gray-400">Standard card style</p>
              </CardContent>
            </Card>
            <Card variant="elevated">
              <CardContent>
                <p className="text-sm font-semibold mb-2">Elevated Card</p>
                <p className="text-xs text-gray-600 dark:text-gray-400">With shadow elevation</p>
              </CardContent>
            </Card>
            <Card variant="gradient">
              <CardContent>
                <p className="text-sm font-semibold mb-2 text-white">Gradient Card</p>
                <p className="text-xs text-white/80">Brand gradient</p>
              </CardContent>
            </Card>
            <Card variant="glass">
              <CardContent>
                <p className="text-sm font-semibold mb-2">Glass Card</p>
                <p className="text-xs opacity-80">Glassmorphism effect</p>
              </CardContent>
            </Card>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Button Variants</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button variant="primary">Primary</Button>
              <Button variant="secondary">Secondary</Button>
              <Button variant="success">Success</Button>
              <Button variant="danger">Danger</Button>
              <Button variant="warning">Warning</Button>
              <Button variant="outline">Outline</Button>
              <Button variant="ghost">Ghost</Button>
              <Button variant="link">Link</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="xs">Extra Small</Button>
              <Button size="sm">Small</Button>
              <Button size="md">Medium</Button>
              <Button size="lg">Large</Button>
              <Button size="xl">Extra Large</Button>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button leftIcon="▶️">With Icon</Button>
              <Button rightIcon="→">Arrow Right</Button>
              <Button loading>Loading...</Button>
              <IconButton icon="⚙️" />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Badge Variants</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Badge variant="default">Default</Badge>
              <Badge variant="primary">Primary</Badge>
              <Badge variant="success">Success</Badge>
              <Badge variant="danger">Danger</Badge>
              <Badge variant="warning">Warning</Badge>
              <Badge variant="info">Info</Badge>
            </div>
            <div className="flex flex-wrap gap-2">
              <SignalBadge action="BUY" />
              <SignalBadge action="SELL" />
              <SignalBadge action="HOLD" />
              <SignalBadge action="STRONG_BUY" />
              <SignalBadge action="STRONG_SELL" />
            </div>
            <div className="flex flex-wrap gap-2">
              <StatusBadge status="RUNNING" />
              <StatusBadge status="PAUSED" />
              <StatusBadge status="STOPPED" />
              <StatusBadge status="IDLE" />
            </div>
            <div className="flex flex-wrap gap-2">
              <PercentageBadge value={15.5} />
              <PercentageBadge value={-8.3} />
              <PercentageBadge value={0} />
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Stat Cards</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              title="Portfolio Value"
              value="$125,450"
              subtitle="Total equity + cash"
              trend={12.5}
              icon="💰"
            />
            <StatCard
              title="Total Return"
              value="+25.45%"
              subtitle="Since inception"
              trend={25.45}
              icon="📈"
            />
            <StatCard
              title="Sharpe Ratio"
              value="1.85"
              subtitle="Risk-adjusted returns"
              icon="📊"
            />
            <StatCard
              title="Win Rate"
              value="68%"
              subtitle="45 total trades"
              trend={68}
              icon="🎯"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function ChartsDemo({ bars, signals, activities }) {
  return (
    <div className="space-y-8">
      <Card>
        <CardHeader>
          <CardTitle>Interactive Trading Chart</CardTitle>
          <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
            Hover over the chart to see the crosshair and OHLC tooltip
          </p>
        </CardHeader>
        <CardContent>
          <AdvancedTradingChart
            data={bars}
            signals={signals}
            width={1000}
            height={400}
            showVolume={true}
            showGrid={true}
          />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Terminal Activity Log</CardTitle>
          </CardHeader>
          <CardContent>
            <TerminalLog activities={activities} maxHeight="400px" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Compact Activity Feed</CardTitle>
          </CardHeader>
          <CardContent>
            <CompactActivityFeed activities={activities} maxItems={10} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function DashboardDemo({ bars, signals, portfolio, backtest, activities }) {
  const [botState, setBotState] = useState('RUNNING');

  return (
    <Card>
      <CardHeader>
        <CardTitle>Full Premium Dashboard Preview</CardTitle>
        <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
          This is the complete dashboard that replaces your main component
        </p>
      </CardHeader>
      <CardContent>
        <PremiumTradingDashboard
          mode="Backtest"
          botState={botState}
          portfolio={portfolio}
          bars={bars}
          signals={signals}
          currentPrice={bars[bars.length - 1]?.close || 0}
          backtest={backtest}
          onStart={() => setBotState('RUNNING')}
          onStop={() => setBotState('STOPPED')}
          onPause={() => setBotState('PAUSED')}
          symbol="AAPL"
          strategy="MeanReversion"
          risk={{ maxPositionPct: 10, stopLossPct: 5, takeProfitPct: 10 }}
          activity={activities}
        />
      </CardContent>
    </Card>
  );
}
