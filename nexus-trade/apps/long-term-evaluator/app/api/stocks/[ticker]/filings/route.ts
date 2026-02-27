import { NextRequest } from "next/server";
import { getTickerFilings } from "@/lib/services/evaluationService";
import { apiError, apiOk, rateLimitOrThrow } from "@/lib/http";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ ticker: string }> }
) {
  try {
    rateLimitOrThrow(req);

    const { ticker } = await context.params;
    const { searchParams } = new URL(req.url);
    const limit = Number(searchParams.get("limit") || 20);

    const payload = await getTickerFilings(ticker, limit);
    return apiOk(payload, payload.sources, payload.partial);
  } catch (error) {
    if (error instanceof Response) return error;
    return apiError(error instanceof Error ? error.message : "Failed to fetch ticker filings", 500);
  }
}
