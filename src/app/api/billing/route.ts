import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { authorizeBilling } from "@/application/billing-service";
import { billingService } from "@/infrastructure/billing";
import { getEnv } from "@/lib/env";
import { isBillingSchemaMissing } from "@/infrastructure/billing/setup-error";
export const runtime = "nodejs";
const input = z.discriminatedUnion("action", [
  z.object({ action: z.literal("refresh") }).strict(),
  z.object({ action: z.literal("simulate_trial_expiry") }).strict(),
  z.object({ action: z.literal("portal") }).strict(),
  z.object({ action: z.literal("cancel") }).strict(),
  z
    .object({
      action: z.literal("subscribe"),
      plan: z.enum(["starter", "growth", "scale"]),
      capacity: z.number().int().optional(),
    })
    .strict(),
]);
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (
    !origin ||
    origin !== new URL(getEnv().BILLING_BASE_URL || request.url).origin
  )
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  const cookie = (await cookies()).get("kept_session")?.value;
  const user = await getAuthUserFromSession(cookie);
  if (!user)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    authorizeBilling(user.person, user.organization.id);
  } catch {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  try {
    const body = input.parse(await request.json());
    if (body.action === "refresh")
      return NextResponse.json(
        { billing: await billingService().refresh(user.organization.id) },
        { headers: { "Cache-Control": "no-store" } },
      );
    if (body.action === "simulate_trial_expiry") {
      if (
        getEnv().BILLING_PROVIDER !== "mock" ||
        getEnv().APP_DATA_MODE !== "mock"
      )
        return NextResponse.json(
          { error: "Local mock action only" },
          { status: 403 },
        );
      await billingService().simulateTrialExpiry(user.organization.id);
      return NextResponse.json({ url: "/billing-required" });
    }
    const url = await billingService().manage(
      user.organization.id,
      body.action,
      body.action === "subscribe" ? body.plan : undefined,
      body.action === "subscribe" ? body.capacity : undefined,
    );
    return NextResponse.json({ url: url ?? "/settings/billing" });
  } catch (error) {
    if (isBillingSchemaMissing(error))
      return NextResponse.json(
        {
          error:
            "Billing setup is incomplete. Ask the workspace operator to apply the billing migration.",
        },
        { status: 503 },
      );
    return NextResponse.json(
      {
        error:
          error instanceof z.ZodError
            ? "Invalid billing request"
            : error instanceof Error
              ? error.message
              : "Billing request failed",
      },
      { status: 400 },
    );
  }
}
