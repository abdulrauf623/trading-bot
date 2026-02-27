import { NextRequest } from "next/server";
import { buildWellPerformingFeed } from "@/lib/services/feedService";
import { apiError, apiOk, rateLimitOrThrow } from "@/lib/http";

export async function GET(req: NextRequest) {
  try {
    rateLimitOrThrow(req);

    const { searchParams } = new URL(req.url);
    const universe = searchParams.get("universe");
    const lookback = searchParams.get("lookback");
    const limit = Number(searchParams.get("limit") || 25);

    const payload = await buildWellPerformingFeed({
      universe,
      lookback,
      limit,
    });

    return apiOk(
      {
        definition: payload.definition,
        items: payload.items,
      },
      payload.sources,
      payload.partial
    );
  } catch (error) {
    if (error instanceof Response) return error;
    return apiError(error instanceof Error ? error.message : "Failed to build feed", 500);
  }
}
