import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { requireAiAdmin } from "@/lib/auth/ai-admin";
import { testUnsavedProviderConnection } from "@/application/organization-ai-service";

export async function POST(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const auth = await requireAiAdmin(request, params);
  if (auth instanceof NextResponse) return auth;

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, auth.orgId, async () => {
    try {
      const body = await request.json() as { provider?: string; config?: Record<string, unknown> };
      if (!body.provider || typeof body.config !== "object" || body.config === null) {
        return NextResponse.json({ error: "provider and config are required" }, { status: 400 });
      }
      // Credentials are validated with the provider but never persisted.
      const result = await testUnsavedProviderConnection(auth.orgId, {
        provider: String(body.provider),
        label: "test",
        config: body.config,
      });
      return NextResponse.json(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Test failed";
      return NextResponse.json({ error: message }, { status: 400 });
    }
  });
}
