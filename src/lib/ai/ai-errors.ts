import { NextResponse } from "next/server";
import { AiConfigurationError } from "@/infrastructure/ai/org-runtime";

/**
 * Convert an AI failure into a user-safe response.
 *
 * - A missing/invalid organisation configuration returns a clear, actionable
 *   message so the user knows an administrator must configure AI.
 * - Any other provider failure is reduced to a generic message; raw provider
 *   bodies, credentials and stack traces are never returned to the client.
 */
export function aiFailureResponse(
  error: unknown,
  extra: Record<string, unknown> = {},
): NextResponse {
  if (error instanceof AiConfigurationError) {
    return NextResponse.json({ error: error.message, ...extra }, { status: 503 });
  }
  return NextResponse.json(
    { error: "AI request failed. Please try again.", ...extra },
    { status: 502 },
  );
}
