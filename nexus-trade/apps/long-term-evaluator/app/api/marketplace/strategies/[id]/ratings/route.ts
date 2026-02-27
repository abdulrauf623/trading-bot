/**
 * Strategy Ratings API Route
 *
 * Add ratings and reviews to strategies
 */

import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/marketplace/strategies/[id]/ratings
 *
 * Get ratings for a strategy
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const ratings = await prisma.strategyRating.findMany({
      where: { strategyId: params.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    // Calculate average
    const avgRating =
      ratings.length > 0
        ? ratings.reduce((sum, r) => sum + r.rating, 0) / ratings.length
        : null;

    return NextResponse.json({
      ratings,
      avgRating,
      totalRatings: ratings.length,
    });
  } catch (error) {
    console.error('Error fetching ratings:', error);
    return NextResponse.json(
      { error: 'Failed to fetch ratings' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/marketplace/strategies/[id]/ratings
 *
 * Add or update a rating
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json();

    // Validate rating
    if (!body.rating || body.rating < 1 || body.rating > 5) {
      return NextResponse.json(
        { error: 'Rating must be between 1 and 5' },
        { status: 400 }
      );
    }

    // TODO: Get user ID from auth
    const userId = body.userId || 'anonymous';

    // Upsert rating
    const rating = await prisma.strategyRating.upsert({
      where: {
        strategyId_userId: {
          strategyId: params.id,
          userId,
        },
      },
      create: {
        strategyId: params.id,
        userId,
        rating: body.rating,
        comment: body.comment?.trim().slice(0, 500),
      },
      update: {
        rating: body.rating,
        comment: body.comment?.trim().slice(0, 500),
      },
    });

    // Recalculate average rating
    const allRatings = await prisma.strategyRating.findMany({
      where: { strategyId: params.id },
    });

    const avgRating =
      allRatings.reduce((sum, r) => sum + r.rating, 0) / allRatings.length;

    // Update strategy
    await prisma.strategy.update({
      where: { id: params.id },
      data: { avgRating },
    });

    return NextResponse.json(rating, { status: 201 });
  } catch (error) {
    console.error('Error creating rating:', error);
    return NextResponse.json(
      { error: 'Failed to create rating' },
      { status: 500 }
    );
  }
}
