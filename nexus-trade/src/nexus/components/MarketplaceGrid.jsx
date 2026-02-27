/**
 * Marketplace Grid Component
 *
 * Browse and discover trading strategies from the community
 */

import React, { useState, useEffect } from 'react';

function StarRating({ rating, size = 'md' }) {
  const sizeClasses = {
    sm: 'text-xs',
    md: 'text-sm',
    lg: 'text-lg',
  };

  const stars = [];
  for (let i = 1; i <= 5; i++) {
    stars.push(
      <span
        key={i}
        className={`${sizeClasses[size]} ${
          i <= Math.round(rating) ? 'text-yellow-500' : 'text-gray-300'
        }`}
      >
        ★
      </span>
    );
  }

  return (
    <div className="flex items-center gap-1">
      {stars}
      {rating && <span className="text-xs text-gray-600 ml-1">({rating.toFixed(1)})</span>}
    </div>
  );
}

function StrategyCard({ strategy, onImport, onViewDetails }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 hover:border-blue-300 hover:shadow-lg transition-all p-4">
      {/* Header */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex-1">
          <h3 className="font-semibold text-gray-800 text-lg mb-1">{strategy.name}</h3>
          <div className="flex items-center gap-2 text-xs text-gray-500">
            <span>by {strategy.authorId}</span>
            <span>•</span>
            <span>{new Date(strategy.createdAt).toLocaleDateString()}</span>
          </div>
        </div>
      </div>

      {/* Description */}
      <p className="text-sm text-gray-600 mb-3 line-clamp-2">{strategy.description}</p>

      {/* Tags */}
      {strategy.tags && strategy.tags.length > 0 && (
        <div className="flex flex-wrap gap-1 mb-3">
          {strategy.tags.slice(0, 3).map((tag, i) => (
            <span
              key={i}
              className="px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded-full"
            >
              {tag}
            </span>
          ))}
          {strategy.tags.length > 3 && (
            <span className="px-2 py-1 bg-gray-100 text-gray-600 text-xs rounded-full">
              +{strategy.tags.length - 3} more
            </span>
          )}
        </div>
      )}

      {/* Stats */}
      <div className="flex items-center justify-between mb-3 pt-3 border-t border-gray-100">
        <StarRating rating={strategy.avgRating || 0} size="sm" />
        <div className="flex items-center gap-3 text-xs text-gray-600">
          <span>📥 {strategy.downloads || 0}</span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex gap-2">
        <button
          onClick={() => onViewDetails(strategy)}
          className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
        >
          View Details
        </button>
        <button
          onClick={() => onImport(strategy)}
          className="flex-1 px-3 py-2 bg-blue-600 text-white rounded-md text-sm font-medium hover:bg-blue-700"
        >
          Import
        </button>
      </div>
    </div>
  );
}

export function MarketplaceGrid({ onImport }) {
  const [strategies, setStrategies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [selectedTags, setSelectedTags] = useState([]);

  // Load strategies
  useEffect(() => {
    loadStrategies();
  }, [sortBy, selectedTags]);

  const loadStrategies = async () => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams({
        sortBy,
        order: sortBy === 'createdAt' ? 'desc' : 'desc',
        limit: '50',
      });

      if (selectedTags.length > 0) {
        params.append('tags', selectedTags.join(','));
      }

      if (searchQuery) {
        params.append('search', searchQuery);
      }

      const response = await fetch(`/api/marketplace/strategies?${params}`);

      if (!response.ok) {
        throw new Error('Failed to load strategies');
      }

      const data = await response.json();
      setStrategies(data.strategies || []);
    } catch (err) {
      console.error('Error loading strategies:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = (e) => {
    e.preventDefault();
    loadStrategies();
  };

  const handleViewDetails = (strategy) => {
    // Open details modal or navigate to details page
    window.open(`/marketplace/strategies/${strategy.id}`, '_blank');
  };

  const availableTags = [
    'moving-average',
    'momentum',
    'mean-reversion',
    'trend-following',
    'breakout',
    'ml',
    'volatility',
  ];

  return (
    <div className="bg-gray-50 min-h-screen p-6">
      {/* Header */}
      <div className="max-w-7xl mx-auto mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Strategy Marketplace</h1>
        <p className="text-gray-600">
          Discover and import trading strategies shared by the community
        </p>
      </div>

      {/* Filters */}
      <div className="max-w-7xl mx-auto mb-6 bg-white rounded-lg shadow-sm p-4">
        <form onSubmit={handleSearch} className="flex flex-col md:flex-row gap-4">
          {/* Search */}
          <div className="flex-1">
            <input
              type="text"
              placeholder="Search strategies..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-md"
            />
          </div>

          {/* Sort */}
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-md"
          >
            <option value="createdAt">Newest</option>
            <option value="avgRating">Top Rated</option>
            <option value="downloads">Most Downloaded</option>
          </select>

          {/* Search button */}
          <button
            type="submit"
            className="px-6 py-2 bg-blue-600 text-white rounded-md font-medium hover:bg-blue-700"
          >
            Search
          </button>
        </form>

        {/* Tags */}
        <div className="mt-4 flex flex-wrap gap-2">
          {availableTags.map((tag) => (
            <button
              key={tag}
              onClick={() => {
                if (selectedTags.includes(tag)) {
                  setSelectedTags(selectedTags.filter((t) => t !== tag));
                } else {
                  setSelectedTags([...selectedTags, tag]);
                }
              }}
              className={`px-3 py-1 rounded-full text-sm font-medium ${
                selectedTags.includes(tag)
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {/* Grid */}
      <div className="max-w-7xl mx-auto">
        {loading && (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
            <span className="ml-4 text-gray-600">Loading strategies...</span>
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4 text-red-800">
            <p className="font-semibold">Error loading strategies</p>
            <p className="text-sm mt-1">{error}</p>
          </div>
        )}

        {!loading && !error && strategies.length === 0 && (
          <div className="text-center py-12 text-gray-500">
            <p className="text-lg font-medium">No strategies found</p>
            <p className="text-sm mt-1">Try adjusting your search or filters</p>
          </div>
        )}

        {!loading && !error && strategies.length > 0 && (
          <>
            <div className="mb-4 text-sm text-gray-600">
              Found {strategies.length} strategies
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {strategies.map((strategy) => (
                <StrategyCard
                  key={strategy.id}
                  strategy={strategy}
                  onImport={onImport}
                  onViewDetails={handleViewDetails}
                />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default MarketplaceGrid;
