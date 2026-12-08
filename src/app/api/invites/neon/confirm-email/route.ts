import { NextResponse } from "next/server";
import { z } from "zod";
import {
  neonError,
  neonRequestOrigin,
  neonRuntime,
} from "@/infrastructure/invitations/neon-handlers";
import type { NeonInvitationClient } from "@/infrastructure/invitations/neon-client";
export const runtime = "nodejs";
const input = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("send"),
      invitationId: z.string().min(1).max(200),
    })
    .strict(),
  z
    .object({
      action: z.literal("confirm"),
      invitationId: z.string().min(1).max(200),
      code: z.string().regex(/^\d{6,8}$/),
    })
    .strict(),
]);
export async function POST(request: Request) {
  let provider: NeonInvitationClient | undefined;
  let response: NextResponse;
  try {
    neonRequestOrigin(request);
    const body = input.parse(await request.json());
    const context = await neonRuntime();
    provider = context.provider;
    if (body.action === "send") {
      await context.service.sendEmailConfirmation(body.invitationId);
      response = NextResponse.json(
        { success: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    } else {
      const result = await context.service.confirmEmailAndAccept(
        body.invitationId,
        body.code,
      );
      response = NextResponse.json(
        { ...result, accepted: true },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
  } catch (error) {
    response = neonError(error);
  }
  // Preserve a legitimate refreshed session even if the later membership transaction needs retrying.
  const session = provider?.sessionUpdate();
  if (session && !response.ok) {
    response = NextResponse.json(
      { ...(await response.json()), emailConfirmed: true },
      { status: response.status },
    );
  }
  response.headers.set("Cache-Control", "no-store");
  if (session)
    response.cookies.set("kept_session", session, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: 604800,
    });
  return response;
}
