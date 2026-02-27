import { NextRequest } from "next/server";
import { evaluateTickerLongTerm } from "@/lib/services/evaluationService";
import { apiError, apiOk, rateLimitOrThrow } from "@/lib/http";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ ticker: string }> }
) {
  try {
    rateLimitOrThrow(req);

    const { ticker } = await context.params;
    const { searchParams } = new URL(req.url);
    const newsWindow = searchParams.get("newsWindow");

    const payload = await evaluateTickerLongTerm(ticker, newsWindow);
    return apiOk(payload, payload.sources, payload.partial);
  } catch (error) {
    if (error instanceof Response) return error;
    return apiError(error instanceof Error ? error.message : "Failed to evaluate ticker", 500);
  }
}
