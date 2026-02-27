/**
 * Unified Signals API Route
 *
 * Combines evaluation + news + technical signal in one response
 * to reduce client calls from 3 to 1.
 */

import { NextRequest, NextResponse } from 'next/server';
import { evaluationService } from '@/lib/services/evaluationService';
import { newsService } from '@/lib/services/newsService';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface SignalsResponse {
  ticker: string;
  timestamp: string;
  evaluation: {
    score: number;
    blocks: {
      financial: number;
      valuation: number;
      growth: number;
      quality: number;
    };
    explanation?: string;
  };
  news: {
    items: any[];
    redFlags: any[];
    greenFlags: any[];
  };
  context: {
    longTermScore: number;
    hasRedFlags: boolean;
    hasGreenFlags: boolean;
    newsCount: number;
  };
}

const RED_FLAG_TAGS = ['lawsuit', 'regulatory', 'earnings_miss', 'investigation', 'bankruptcy'];
const GREEN_FLAG_TAGS = ['earnings_beat', 'innovation', 'partnership', 'acquisition', 'expansion'];

export async function GET(
  request: NextRequest,
  { params }: { params: { ticker: string } }
) {
  try {
    const ticker = params.ticker.toUpperCase();

    // Fetch evaluation and news in parallel
    const [evaluation, newsResult] = await Promise.all([
      evaluationService.evaluateTicker(ticker).catch(error => {
        console.error(`Evaluation failed for ${ticker}:`, error);
        return {
          ticker,
          score: 50,
          blocks: { financial: 50, valuation: 50, growth: 50, quality: 50 },
          explanation: 'Evaluation service unavailable',
        };
      }),
      newsService.getNewsForTicker(ticker, { maxItems: 20 }).catch(error => {
        console.error(`News failed for ${ticker}:`, error);
        return { items: [] };
      }),
    ]);

    // Extract red flags and green flags
    const newsItems = newsResult.items || [];
    const redFlags = newsItems.filter(item =>
      item.tags?.some((tag: string) => RED_FLAG_TAGS.includes(tag))
    );
    const greenFlags = newsItems.filter(item =>
      item.tags?.some((tag: string) => GREEN_FLAG_TAGS.includes(tag))
    );

    // Build unified response
    const response: SignalsResponse = {
      ticker,
      timestamp: new Date().toISOString(),
      evaluation: {
        score: evaluation.score || 50,
        blocks: evaluation.blocks || {
          financial: 50,
          valuation: 50,
          growth: 50,
          quality: 50,
        },
        explanation: evaluation.explanation,
      },
      news: {
        items: newsItems,
        redFlags,
        greenFlags,
      },
      context: {
        longTermScore: evaluation.score || 50,
        hasRedFlags: redFlags.length > 0,
        hasGreenFlags: greenFlags.length > 0,
        newsCount: newsItems.length,
      },
    };

    return NextResponse.json(response, {
      headers: {
        'Cache-Control': 'public, max-age=14400', // 4 hours
      },
    });

  } catch (error) {
    console.error('Signals API error:', error);

    return NextResponse.json(
      {
        error: 'Failed to fetch signals',
        message: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
