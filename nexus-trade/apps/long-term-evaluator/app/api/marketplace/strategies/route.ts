/**
 * Strategy Marketplace API Routes
 *
 * CRUD operations for trading strategies
 */

import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/marketplace/strategies
 *
 * List strategies with optional filters
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    // Filters
    const search = searchParams.get('search');
    const sortBy = searchParams.get('sortBy') || 'createdAt';
    const order = searchParams.get('order') || 'desc';
    const tags = searchParams.get('tags')?.split(',').filter(Boolean);
    const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100);
    const offset = parseInt(searchParams.get('offset') || '0');

    // Build query
    const where: any = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { description: { contains: search, mode: 'insensitive' } },
        { authorId: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (tags && tags.length > 0) {
      where.tags = { hasSome: tags };
    }

    // Execute query
    const [strategies, total] = await Promise.all([
      prisma.strategy.findMany({
        where,
        orderBy: { [sortBy]: order },
        take: limit,
        skip: offset,
        select: {
          id: true,
          name: true,
          description: true,
          authorId: true,
          tags: true,
          downloads: true,
          avgRating: true,
          createdAt: true,
          updatedAt: true,
          // Don't include code in list (too large)
        },
      }),
      prisma.strategy.count({ where }),
    ]);

    return NextResponse.json({
      strategies,
      total,
      limit,
      offset,
    });
  } catch (error) {
    console.error('Error fetching strategies:', error);
    return NextResponse.json(
      { error: 'Failed to fetch strategies' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/marketplace/strategies
 *
 * Publish a new strategy
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validate required fields
    if (!body.name || !body.code || !body.paramsJson) {
      return NextResponse.json(
        { error: 'Missing required fields: name, code, paramsJson' },
        { status: 400 }
      );
    }

    // TODO: Validate code security (in production)
    // validateStrategyCode(body.code)

    // Rate limiting: Check if user has published too many today
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const todayCount = await prisma.strategy.count({
      where: {
        authorId: body.authorId || 'anonymous',
        createdAt: { gte: today },
      },
    });

    if (todayCount >= 5) {
      return NextResponse.json(
        { error: 'Rate limit exceeded: max 5 strategies per day' },
        { status: 429 }
      );
    }

    // Create strategy
    const strategy = await prisma.strategy.create({
      data: {
        authorId: body.authorId || 'anonymous',
        name: body.name.trim().slice(0, 100),
        description: (body.description || '').trim().slice(0, 1000),
        code: body.code,
        paramsJson: body.paramsJson,
        tags: body.tags || [],
      },
    });

    return NextResponse.json(strategy, { status: 201 });
  } catch (error) {
    console.error('Error creating strategy:', error);
    return NextResponse.json(
      { error: 'Failed to create strategy' },
      { status: 500 }
    );
  }
}
