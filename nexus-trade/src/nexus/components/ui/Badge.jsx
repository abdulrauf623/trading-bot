/**
 * Premium Badge Component
 *
 * Status indicators, labels, and tags
 */

import React from 'react';

export function Badge({
  children,
  variant = 'default',
  size = 'md',
  dot = false,
  pulse = false,
  icon,
  className = '',
}) {
  const variants = {
    default: 'bg-gray-100 dark:bg-dark-200 text-gray-800 dark:text-gray-200',
    primary: 'bg-brand-100 dark:bg-brand-900/30 text-brand-800 dark:text-brand-200',
    success: 'bg-success-100 dark:bg-success-900/30 text-success-800 dark:text-success-200',
    danger: 'bg-danger-100 dark:bg-danger-900/30 text-danger-800 dark:text-danger-200',
    warning: 'bg-warning-100 dark:bg-warning-900/30 text-warning-800 dark:text-warning-200',
    info: 'bg-blue-100 dark:bg-blue-900/30 text-blue-800 dark:text-blue-200',
    buy: 'bg-success-500 text-white',
    sell: 'bg-danger-500 text-white',
    hold: 'bg-gray-500 text-white',
  };

  const sizes = {
    xs: 'text-xxs px-1.5 py-0.5',
    sm: 'text-xs px-2 py-0.5',
    md: 'text-xs px-2.5 py-1',
    lg: 'text-sm px-3 py-1',
  };

  return (
    <span
      className={`
        ${variants[variant]}
        ${sizes[size]}
        inline-flex items-center gap-1
        font-semibold rounded-full
        ${className}
      `}
    >
      {dot && (
        <span className={`w-1.5 h-1.5 rounded-full ${pulse ? 'animate-pulse' : ''}`} style={{ backgroundColor: 'currentColor' }} />
      )}
      {icon && <span className="opacity-75">{icon}</span>}
      {children}
    </span>
  );
}

export function SignalBadge({ signal, size = 'md', showIcon = true }) {
  const config = {
    BUY: { variant: 'buy', icon: '↑', label: 'BUY' },
    STRONG_BUY: { variant: 'buy', icon: '⇈', label: 'STRONG BUY' },
    SELL: { variant: 'sell', icon: '↓', label: 'SELL' },
    STRONG_SELL: { variant: 'sell', icon: '⇊', label: 'STRONG SELL' },
    HOLD: { variant: 'hold', icon: '━', label: 'HOLD' },
  };

  const signalConfig = config[signal] || config.HOLD;

  return (
    <Badge variant={signalConfig.variant} size={size}>
      {showIcon && signalConfig.icon} {signalConfig.label}
    </Badge>
  );
}

export function StatusBadge({ status, size = 'md' }) {
  const config = {
    RUNNING: { variant: 'success', dot: true, pulse: true, label: 'RUNNING' },
    PAUSED: { variant: 'warning', dot: true, label: 'PAUSED' },
    STOPPED: { variant: 'danger', dot: true, label: 'STOPPED' },
    IDLE: { variant: 'default', dot: true, label: 'IDLE' },
    ACTIVE: { variant: 'success', dot: true, pulse: true, label: 'ACTIVE' },
    PENDING: { variant: 'warning', dot: true, label: 'PENDING' },
    FILLED: { variant: 'success', dot: false, label: 'FILLED' },
    CANCELLED: { variant: 'danger', dot: false, label: 'CANCELLED' },
    REJECTED: { variant: 'danger', dot: false, label: 'REJECTED' },
  };

  const statusConfig = config[status] || config.IDLE;

  return (
    <Badge
      variant={statusConfig.variant}
      size={size}
      dot={statusConfig.dot}
      pulse={statusConfig.pulse}
    >
      {statusConfig.label}
    </Badge>
  );
}

export function PercentageBadge({ value, size = 'md', showSign = true }) {
  const isPositive = value >= 0;
  const variant = isPositive ? 'success' : 'danger';
  const sign = showSign ? (isPositive ? '+' : '') : '';

  return (
    <Badge variant={variant} size={size}>
      {sign}{value.toFixed(2)}%
    </Badge>
  );
}

export default Badge;
