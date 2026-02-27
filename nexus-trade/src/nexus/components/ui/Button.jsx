/**
 * Premium Button Component
 *
 * Professional button with multiple variants, sizes, and states
 */

import React from 'react';

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  icon,
  iconPosition = 'left',
  fullWidth = false,
  className = '',
  onClick,
  ...props
}) {
  const variants = {
    primary: 'bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white shadow-md hover:shadow-lg',
    secondary: 'bg-gray-600 hover:bg-gray-700 active:bg-gray-800 text-white shadow-md hover:shadow-lg',
    success: 'bg-success-600 hover:bg-success-700 active:bg-success-800 text-white shadow-md hover:shadow-lg',
    danger: 'bg-danger-600 hover:bg-danger-700 active:bg-danger-800 text-white shadow-md hover:shadow-lg',
    warning: 'bg-warning-600 hover:bg-warning-700 active:bg-warning-800 text-white shadow-md hover:shadow-lg',
    outline: 'bg-transparent border-2 border-gray-300 dark:border-dark-300 hover:border-brand-500 text-gray-700 dark:text-gray-200 hover:text-brand-600',
    ghost: 'bg-transparent hover:bg-gray-100 dark:hover:bg-dark-100 text-gray-700 dark:text-gray-200',
    link: 'bg-transparent text-brand-600 hover:text-brand-700 hover:underline',
  };

  const sizes = {
    xs: 'px-2 py-1 text-xs',
    sm: 'px-3 py-1.5 text-sm',
    md: 'px-4 py-2 text-sm',
    lg: 'px-6 py-3 text-base',
    xl: 'px-8 py-4 text-lg',
  };

  const isDisabled = disabled || loading;

  return (
    <button
      className={`
        ${variants[variant]}
        ${sizes[size]}
        ${fullWidth ? 'w-full' : ''}
        ${isDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
        inline-flex items-center justify-center gap-2
        font-semibold rounded-lg
        transition-all duration-200
        focus:outline-none focus:ring-2 focus:ring-brand-500 focus:ring-offset-2
        disabled:opacity-50 disabled:cursor-not-allowed
        ${className}
      `}
      disabled={isDisabled}
      onClick={onClick}
      {...props}
    >
      {loading && (
        <svg className="animate-spin h-4 w-4" fill="none" viewBox="0 0 24 24">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      )}
      {icon && iconPosition === 'left' && !loading && icon}
      {children}
      {icon && iconPosition === 'right' && !loading && icon}
    </button>
  );
}

export function ButtonGroup({ children, className = '' }) {
  return (
    <div className={`inline-flex rounded-lg shadow-sm ${className}`} role="group">
      {React.Children.map(children, (child, index) => {
        if (!React.isValidElement(child)) return child;

        const isFirst = index === 0;
        const isLast = index === React.Children.count(children) - 1;

        return React.cloneElement(child, {
          className: `
            ${child.props.className || ''}
            ${isFirst ? 'rounded-l-lg rounded-r-none' : ''}
            ${isLast ? 'rounded-r-lg rounded-l-none' : ''}
            ${!isFirst && !isLast ? 'rounded-none' : ''}
            ${!isFirst ? 'border-l-0' : ''}
          `
        });
      })}
    </div>
  );
}

export function IconButton({ icon, tooltip, variant = 'ghost', size = 'md', className = '', ...props }) {
  const sizes = {
    xs: 'w-6 h-6 text-xs',
    sm: 'w-8 h-8 text-sm',
    md: 'w-10 h-10 text-base',
    lg: 'w-12 h-12 text-lg',
  };

  return (
    <Button
      variant={variant}
      className={`${sizes[size]} !p-0 ${className}`}
      title={tooltip}
      {...props}
    >
      {icon}
    </Button>
  );
}

export default Button;
