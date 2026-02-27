/**
 * Premium Card Component
 *
 * Professional card with multiple variants, animations, and glassmorphism effects
 */

import React from 'react';

export function Card({
  children,
  className = '',
  variant = 'default',
  hover = false,
  glow = false,
  glass = false,
  border = true,
  padding = 'md',
  onClick,
  ...props
}) {
  const variants = {
    default: 'bg-white dark:bg-dark-100 border-gray-200 dark:border-dark-200',
    elevated: 'bg-white dark:bg-dark-100 border-gray-200 dark:border-dark-200 shadow-lg',
    flat: 'bg-gray-50 dark:bg-dark-50 border-transparent',
    gradient: 'bg-gradient-to-br from-brand-500 to-brand-700 border-transparent text-white',
    success: 'bg-success-50 dark:bg-success-900/20 border-success-200 dark:border-success-700',
    danger: 'bg-danger-50 dark:bg-danger-900/20 border-danger-200 dark:border-danger-700',
    warning: 'bg-warning-50 dark:bg-warning-900/20 border-warning-200 dark:border-warning-700',
    glass: 'bg-white/10 dark:bg-dark-100/10 backdrop-blur-md border-white/20 dark:border-dark-200/20',
  };

  const paddings = {
    none: 'p-0',
    sm: 'p-3',
    md: 'p-4',
    lg: 'p-6',
    xl: 'p-8',
  };

  const hoverClass = hover ? 'hover:shadow-xl hover:-translate-y-0.5 transition-all duration-200 cursor-pointer' : '';
  const glowClass = glow ? 'shadow-glow-md' : '';
  const glassClass = glass ? 'backdrop-blur-xl bg-white/5 dark:bg-dark-100/5' : '';
  const borderClass = border ? 'border' : 'border-0';

  return (
    <div
      className={`
        ${variants[glass ? 'glass' : variant]}
        ${paddings[padding]}
        ${borderClass}
        ${hoverClass}
        ${glowClass}
        ${glassClass}
        rounded-xl
        ${className}
      `}
      onClick={onClick}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '', action }) {
  return (
    <div className={`flex items-center justify-between mb-4 ${className}`}>
      <div>{children}</div>
      {action && <div>{action}</div>}
    </div>
  );
}

export function CardTitle({ children, className = '', size = 'md' }) {
  const sizes = {
    sm: 'text-sm font-semibold',
    md: 'text-base font-bold',
    lg: 'text-lg font-bold',
    xl: 'text-xl font-bold',
  };

  return (
    <h3 className={`${sizes[size]} text-gray-900 dark:text-white ${className}`}>
      {children}
    </h3>
  );
}

export function CardContent({ children, className = '' }) {
  return (
    <div className={className}>
      {children}
    </div>
  );
}

export function CardFooter({ children, className = '' }) {
  return (
    <div className={`mt-4 pt-4 border-t border-gray-200 dark:border-dark-200 ${className}`}>
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  change,
  changeType = 'neutral',
  icon,
  trend,
  subtitle,
  loading = false,
  className = ''
}) {
  const changeColors = {
    positive: 'text-success-600 dark:text-success-400 bg-success-50 dark:bg-success-900/20',
    negative: 'text-danger-600 dark:text-danger-400 bg-danger-50 dark:bg-danger-900/20',
    neutral: 'text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-dark-100',
  };

  return (
    <Card className={className} variant="elevated">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-1">
            {label}
          </div>
          {loading ? (
            <div className="h-8 w-24 bg-gray-200 dark:bg-dark-200 animate-pulse rounded"></div>
          ) : (
            <div className="text-2xl font-bold text-gray-900 dark:text-white font-mono">
              {value}
            </div>
          )}
          {subtitle && (
            <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">
              {subtitle}
            </div>
          )}
        </div>
        {icon && (
          <div className="text-2xl opacity-50">
            {icon}
          </div>
        )}
      </div>
      {change !== undefined && (
        <div className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold mt-3 ${changeColors[changeType]}`}>
          {changeType === 'positive' && '↑'}
          {changeType === 'negative' && '↓'}
          {change}
        </div>
      )}
      {trend && (
        <div className="mt-3 h-8">
          {/* Mini sparkline can go here */}
        </div>
      )}
    </Card>
  );
}

export default Card;
