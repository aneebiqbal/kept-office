import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { requireAiAdmin } from "@/lib/auth/ai-admin";
import {
  getOrganizationAiRouting,
  updateOrganizationAiRouting,
  type UpdateRoutingInput,
} from "@/application/organization-ai-service";

function errorResponse(error: unknown): NextResponse {
  const message = error instanceof Error ? error.message : "Request failed";
  const status = message.includes("not found") ? 404 : 400;
  return NextResponse.json({ error: message }, { status });
}

export async function GET(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const auth = await requireAiAdmin(request, params);
  if (auth instanceof NextResponse) return auth;

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, auth.orgId, async (container) => {
    try {
      const routing = await getOrganizationAiRouting(container.repositories.organizationAi, auth.orgId);
      return NextResponse.json({ routing });
    } catch (error) {
      return errorResponse(error);
    }
  });
}

export async function PUT(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const auth = await requireAiAdmin(request, params);
  if (auth instanceof NextResponse) return auth;

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, auth.orgId, async (container) => {
    try {
      const body = await request.json() as Partial<UpdateRoutingInput>;
      if (!body.primaryProviderId || !body.primaryModel) {
        return NextResponse.json({ error: "primaryProviderId and primaryModel are required" }, { status: 400 });
      }
      const routing = await updateOrganizationAiRouting(container.repositories.organizationAi, auth.orgId, {
        primaryProviderId: String(body.primaryProviderId),
        primaryModel: String(body.primaryModel),
        fallbacks: body.fallbacks,
        enabled: body.enabled,
      });
      return NextResponse.json({ routing });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
