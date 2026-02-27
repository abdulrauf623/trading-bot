import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit } from "@/lib/rate-limit/memoryRateLimiter";
import { ApiEnvelope, SourceStatus } from "@/lib/types/domain";
import { DISCLAIMER_TEXT } from "@/lib/constants";

export function getClientKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return "anonymous";
}

export function rateLimitOrThrow(req: NextRequest): void {
  const key = `ip:${getClientKey(req)}`;
  const result = checkRateLimit(key);
  if (!result.allowed) {
    throw new Response(
      JSON.stringify({
        success: false,
        asOf: new Date().toISOString(),
        disclaimer: DISCLAIMER_TEXT,
        partial: true,
        sourcesUsed: [],
        data: null,
        error: `Rate limit exceeded. Retry after ${new Date(result.resetAt).toISOString()}`,
      }),
      { status: 429, headers: { "content-type": "application/json" } }
    );
  }
}

export function apiOk<T>(data: T, sourcesUsed: SourceStatus[], partial = false): NextResponse<ApiEnvelope<T>> {
  return NextResponse.json({
    success: true,
    asOf: new Date().toISOString(),
    disclaimer: DISCLAIMER_TEXT,
    sourcesUsed,
    partial,
    data,
  });
}

export function apiError(message: string, status = 500, sourcesUsed: SourceStatus[] = []): NextResponse {
  return NextResponse.json(
    {
      success: false,
      asOf: new Date().toISOString(),
      disclaimer: DISCLAIMER_TEXT,
      sourcesUsed,
      partial: true,
      error: message,
      data: null,
    },
    { status }
  );
}
