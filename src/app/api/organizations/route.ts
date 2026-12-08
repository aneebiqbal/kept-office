import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { verifiedSessionIdentity } from "@/lib/auth/verified-session";
import { newWorkspaceInput } from "@/application/organization-onboarding";
import { createWorkspace } from "@/infrastructure/billing/create-workspace";
import { isBillingSchemaMissing } from "@/infrastructure/billing/setup-error";
export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin)
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  const identity = await verifiedSessionIdentity(
    (await cookies()).get("kept_session")?.value,
  );
  if (!identity)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const input = newWorkspaceInput.parse(await request.json());
    if (!input.slug)
      return NextResponse.json(
        { error: "Please choose a valid workspace URL" },
        { status: 400 },
      );
    const organization = await createWorkspace(identity.id, input);
    return NextResponse.json(
      {
        organization,
        plan: input.plan,
        capacity: input.trial.capacity,
        trialEndsAt: organization.trialEndsAt,
      },
      { status: 201 },
    );
  } catch (error) {
    if (isBillingSchemaMissing(error))
      return NextResponse.json(
        {
          error:
            "Billing setup is incomplete. Ask the workspace operator to apply the billing migration.",
        },
        { status: 503 },
      );
    const message =
      error instanceof Error ? error.message : "Could not create workspace";
    return NextResponse.json(
      { error: message },
      {
        status:
          message === "Unauthorized"
            ? 401
            : message.includes("already") || message.includes("unique")
              ? 409
              : 400,
      },
    );
  }
}
