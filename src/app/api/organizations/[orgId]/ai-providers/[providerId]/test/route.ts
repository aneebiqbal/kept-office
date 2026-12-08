import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { requireAiAdmin } from "@/lib/auth/ai-admin";
import { testProviderConnection } from "@/application/organization-ai-service";

type RouteParams = { params: Promise<{ orgId: string; providerId: string }> };

export async function POST(request: Request, { params }: RouteParams) {
  const auth = await requireAiAdmin(request, params);
  if (auth instanceof NextResponse) return auth;
  const { providerId } = await params;

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  let model: string | undefined;
  try {
    const body = await request.json().catch(() => ({})) as { model?: string };
    model = typeof body.model === "string" ? body.model : undefined;
  } catch {
    model = undefined;
  }

  return withContainer(() => sessionCookie, auth.orgId, async (container) => {
    try {
      const result = await testProviderConnection(
        container.repositories.organizationAi,
        auth.orgId,
        providerId,
        model,
      );
      return NextResponse.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Test failed";
      const status = message.includes("not found") ? 404 : 400;
      return NextResponse.json({ error: message }, { status });
    }
  });
}
