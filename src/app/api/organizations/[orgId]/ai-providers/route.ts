import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { requireAiAdmin } from "@/lib/auth/ai-admin";
import {
  createProviderConnection,
  listProviderConnections,
  type ProviderConnectionInput,
} from "@/application/organization-ai-service";

function errorResponse(error: unknown): NextResponse {
  const message = error instanceof Error ? error.message : "Request failed";
  const status = message.includes("not found") ? 404 : message.includes("in use") ? 409 : 400;
  return NextResponse.json({ error: message }, { status });
}

export async function GET(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const auth = await requireAiAdmin(request, params);
  if (auth instanceof NextResponse) return auth;

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, auth.orgId, async (container) => {
    try {
      const providers = await listProviderConnections(container.repositories.organizationAi, auth.orgId);
      return NextResponse.json({ providers });
    } catch (error) {
      return errorResponse(error);
    }
  });
}

export async function POST(request: Request, { params }: { params: Promise<{ orgId: string }> }) {
  const auth = await requireAiAdmin(request, params);
  if (auth instanceof NextResponse) return auth;

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, auth.orgId, async (container) => {
    try {
      const body = await request.json() as Partial<ProviderConnectionInput>;
      if (!body.provider || !body.label || typeof body.config !== "object" || body.config === null) {
        return NextResponse.json({ error: "provider, label and config are required" }, { status: 400 });
      }
      const provider = await createProviderConnection(
        container.repositories.organizationAi,
        auth.orgId,
        auth.authUser.person.id,
        {
          provider: String(body.provider),
          label: String(body.label),
          config: body.config as Record<string, unknown>,
          isActive: Boolean(body.isActive ?? true),
        },
      );
      return NextResponse.json({ provider }, { status: 201 });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
