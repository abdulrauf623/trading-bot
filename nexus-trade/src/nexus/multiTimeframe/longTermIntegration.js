/**
 * Long-Term Integration Module
 *
 * Fetches long-term fundamental evaluation data from the evaluator API
 * with IndexedDB caching (24-hour TTL) for performance.
 */

import { openDB } from 'idb';

const CACHE_NAME = 'nexus-longterm-cache';
const CACHE_VERSION = 1;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Initialize IndexedDB for long-term data caching
 */
async function initCache() {
  return openDB(CACHE_NAME, CACHE_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('evaluations')) {
        db.createObjectStore('evaluations', { keyPath: 'ticker' });
      }
    },
  });
}

/**
 * Get cached evaluation if available and not expired
 */
async function getCachedEvaluation(ticker) {
  try {
    const db = await initCache();
    const cached = await db.get('evaluations', ticker);

    if (cached && (Date.now() - cached.timestamp < CACHE_TTL_MS)) {
      return cached.data;
    }

    return null;
  } catch (error) {
    console.warn('Cache read error:', error);
    return null;
  }
}

/**
 * Store evaluation in cache
 */
async function setCachedEvaluation(ticker, data) {
  try {
    const db = await initCache();
    await db.put('evaluations', {
      ticker,
      data,
      timestamp: Date.now(),
    });
  } catch (error) {
    console.warn('Cache write error:', error);
  }
}

/**
 * Fetch long-term fundamental context for a ticker
 *
 * @param {string} ticker - Stock ticker symbol
 * @param {object} options - Fetch options
 * @param {boolean} options.useCache - Whether to use cache (default: true)
 * @param {boolean} options.fallbackToStale - Use stale cache on API failure (default: true)
 * @returns {Promise<object>} Long-term context with score, blocks, and flags
 */
export async function fetchLongTermContext(ticker, options = {}) {
  const { useCache = true, fallbackToStale = true } = options;

  // Try cache first
  if (useCache) {
    const cached = await getCachedEvaluation(ticker);
    if (cached) {
      return cached;
    }
  }

  try {
    // Fetch evaluation and news in parallel
    const [evaluationRes, newsRes] = await Promise.all([
      fetch(`/api/stocks/${ticker}/evaluate`),
      fetch(`/api/stocks/${ticker}/news`),
    ]);

    if (!evaluationRes.ok) {
      throw new Error(`Evaluation API failed: ${evaluationRes.status}`);
    }

    const evaluation = await evaluationRes.json();
    const news = newsRes.ok ? await newsRes.json() : { items: [] };

    // Extract red flags and green flags from news
    const redFlagTags = ['lawsuit', 'regulatory', 'earnings_miss', 'investigation', 'bankruptcy'];
    const greenFlagTags = ['earnings_beat', 'innovation', 'partnership', 'acquisition', 'expansion'];

    const redFlags = news.items?.filter(item =>
      item.tags?.some(tag => redFlagTags.includes(tag))
    ) || [];

    const greenFlags = news.items?.filter(item =>
      item.tags?.some(tag => greenFlagTags.includes(tag))
    ) || [];

    const context = {
      ticker,
      score: evaluation.score || 50,
      blocks: evaluation.blocks || {
        financial: 50,
        valuation: 50,
        growth: 50,
        quality: 50,
      },
      redFlags,
      greenFlags,
      newsCount: news.items?.length || 0,
      lastUpdated: new Date().toISOString(),
    };

    // Cache the result
    await setCachedEvaluation(ticker, context);

    return context;

  } catch (error) {
    console.error('Failed to fetch long-term context:', error);

    // Try to use stale cache as fallback
    if (fallbackToStale) {
      try {
        const db = await initCache();
        const stale = await db.get('evaluations', ticker);
        if (stale) {
          console.warn('Using stale cache for', ticker);
          return {
            ...stale.data,
            isStale: true,
            cacheAge: Date.now() - stale.timestamp,
          };
        }
      } catch (cacheError) {
        console.warn('Stale cache fallback failed:', cacheError);
      }
    }

    // Return neutral context as last resort
    return {
      ticker,
      score: 50,
      blocks: { financial: 50, valuation: 50, growth: 50, quality: 50 },
      redFlags: [],
      greenFlags: [],
      newsCount: 0,
      lastUpdated: new Date().toISOString(),
      isFallback: true,
      error: error.message,
    };
  }
}

/**
 * Batch fetch long-term context for multiple tickers
 *
 * @param {string[]} tickers - Array of ticker symbols
 * @param {object} options - Fetch options
 * @returns {Promise<object>} Map of ticker to context
 */
export async function fetchLongTermContextBatch(tickers, options = {}) {
  const results = {};

  // Fetch in parallel with concurrency limit
  const CONCURRENCY = 5;
  for (let i = 0; i < tickers.length; i += CONCURRENCY) {
    const batch = tickers.slice(i, i + CONCURRENCY);
    const batchResults = await Promise.all(
      batch.map(ticker =>
        fetchLongTermContext(ticker, options)
          .then(context => ({ ticker, context }))
          .catch(error => ({ ticker, error }))
      )
    );

    batchResults.forEach(({ ticker, context, error }) => {
      if (context) {
        results[ticker] = context;
      } else {
        results[ticker] = {
          ticker,
          score: 50,
          blocks: { financial: 50, valuation: 50, growth: 50, quality: 50 },
          redFlags: [],
          greenFlags: [],
          newsCount: 0,
          isFallback: true,
          error: error?.message,
        };
      }
    });
  }

  return results;
}

/**
 * Clear cache for a specific ticker or all tickers
 *
 * @param {string} ticker - Optional ticker to clear (clears all if omitted)
 */
export async function clearCache(ticker = null) {
  try {
    const db = await initCache();
    if (ticker) {
      await db.delete('evaluations', ticker);
    } else {
      await db.clear('evaluations');
    }
    console.log('Cache cleared:', ticker || 'all');
  } catch (error) {
    console.error('Cache clear error:', error);
  }
}

/**
 * Get cache statistics
 */
export async function getCacheStats() {
  try {
    const db = await initCache();
    const allKeys = await db.getAllKeys('evaluations');
    const allValues = await db.getAll('evaluations');

    const now = Date.now();
    const fresh = allValues.filter(v => (now - v.timestamp) < CACHE_TTL_MS).length;
    const stale = allValues.length - fresh;

    return {
      totalEntries: allValues.length,
      freshEntries: fresh,
      staleEntries: stale,
      tickers: allKeys,
    };
  } catch (error) {
    console.error('Cache stats error:', error);
    return { totalEntries: 0, freshEntries: 0, staleEntries: 0, tickers: [] };
  }
}
