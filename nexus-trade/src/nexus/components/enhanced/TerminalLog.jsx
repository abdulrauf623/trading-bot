/**
 * Terminal-Style Activity Log
 *
 * Professional terminal interface for activity monitoring
 */

import React, { useEffect, useRef } from 'react';

export function TerminalLog({ activities = [], maxHeight = '400px', className = '' }) {
  const logRef = useRef();
  const [autoScroll, setAutoScroll] = React.useState(true);

  useEffect(() => {
    if (autoScroll && logRef.current) {
      logRef.current.scrollTop = logRef.current.scrollHeight;
    }
  }, [activities, autoScroll]);

  const getLogIcon = (type) => {
    switch (type) {
      case 'success':
        return '✓';
      case 'error':
        return '✗';
      case 'warning':
        return '⚠';
      case 'trade':
        return '➜';
      case 'signal':
        return '●';
      default:
        return '·';
    }
  };

  const getLogColor = (type) => {
    switch (type) {
      case 'success':
        return 'text-success-400';
      case 'error':
        return 'text-danger-400';
      case 'warning':
        return 'text-warning-400';
      case 'trade':
        return 'text-brand-400';
      case 'signal':
        return 'text-purple-400';
      default:
        return 'text-gray-400';
    }
  };

  return (
    <div
      className={`bg-dark-100 rounded-xl border border-dark-200 overflow-hidden ${className}`}
    >
      {/* Terminal Header */}
      <div className="bg-dark-50 border-b border-dark-200 px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex gap-1.5">
            <div className="w-3 h-3 rounded-full bg-danger-500"></div>
            <div className="w-3 h-3 rounded-full bg-warning-500"></div>
            <div className="w-3 h-3 rounded-full bg-success-500"></div>
          </div>
          <span className="text-xs font-mono text-gray-400 ml-2">
            Activity Log
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setAutoScroll(!autoScroll)}
            className={`text-xs font-mono px-2 py-1 rounded ${
              autoScroll
                ? 'bg-brand-600 text-white'
                : 'bg-dark-200 text-gray-400'
            }`}
          >
            Auto-scroll
          </button>
        </div>
      </div>

      {/* Terminal Body */}
      <div
        ref={logRef}
        className="font-mono text-xs overflow-y-auto p-4 space-y-1"
        style={{ maxHeight }}
      >
        {activities.length === 0 ? (
          <div className="text-gray-500 text-center py-8">
            Waiting for activity...
          </div>
        ) : (
          activities.map((activity, index) => (
            <div
              key={index}
              className="flex items-start gap-2 hover:bg-dark-50/50 rounded px-2 py-1 transition-colors"
            >
              <span className="text-gray-600 dark:text-gray-500 whitespace-nowrap">
                {new Date(activity.timestamp).toLocaleTimeString()}
              </span>
              <span className={`${getLogColor(activity.type)} flex-shrink-0`}>
                {getLogIcon(activity.type)}
              </span>
              <span className="text-gray-300 break-words flex-1">
                {activity.msg}
              </span>
            </div>
          ))
        )}
      </div>

      {/* Terminal Footer */}
      <div className="bg-dark-50 border-t border-dark-200 px-4 py-2 flex items-center justify-between text-xs font-mono text-gray-500">
        <span>{activities.length} entries</span>
        <span>Press Cmd+K for commands</span>
      </div>
    </div>
  );
}

export function CompactActivityFeed({ activities = [], maxItems = 5, className = '' }) {
  return (
    <div className={`space-y-1 ${className}`}>
      {activities.slice(-maxItems).reverse().map((activity, index) => (
        <div
          key={index}
          className="flex items-center gap-2 text-xs py-1.5 px-2 rounded hover:bg-gray-50 dark:hover:bg-dark-100 transition-colors"
        >
          <div
            className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
              activity.type === 'success'
                ? 'bg-success-500'
                : activity.type === 'error'
                ? 'bg-danger-500'
                : activity.type === 'warning'
                ? 'bg-warning-500'
                : 'bg-brand-500'
            }`}
          />
          <span className="text-gray-600 dark:text-gray-400 font-mono text-xxs whitespace-nowrap">
            {new Date(activity.timestamp).toLocaleTimeString()}
          </span>
          <span className="text-gray-900 dark:text-gray-100 truncate flex-1">
            {activity.msg}
          </span>
        </div>
      ))}
      {activities.length === 0 && (
        <div className="text-center py-4 text-gray-500 dark:text-gray-400 text-xs">
          No recent activity
        </div>
      )}
    </div>
  );
}

export default TerminalLog;
