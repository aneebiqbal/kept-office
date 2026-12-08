import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { requireAiAdmin } from "@/lib/auth/ai-admin";
import {
  deleteProviderConnection,
  getProviderConnection,
  updateProviderConnection,
  type UpdateProviderConnectionInput,
} from "@/application/organization-ai-service";

function errorResponse(error: unknown): NextResponse {
  const message = error instanceof Error ? error.message : "Request failed";
  const status = message.includes("not found") ? 404 : message.includes("in use") ? 409 : 400;
  return NextResponse.json({ error: message }, { status });
}

type RouteParams = { params: Promise<{ orgId: string; providerId: string }> };

export async function GET(request: Request, { params }: RouteParams) {
  const auth = await requireAiAdmin(request, params);
  if (auth instanceof NextResponse) return auth;
  const { providerId } = await params;

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, auth.orgId, async (container) => {
    try {
      const provider = await getProviderConnection(container.repositories.organizationAi, auth.orgId, providerId);
      return NextResponse.json({ provider });
    } catch (error) {
      return errorResponse(error);
    }
  });
}

export async function PATCH(request: Request, { params }: RouteParams) {
  const auth = await requireAiAdmin(request, params);
  if (auth instanceof NextResponse) return auth;
  const { providerId } = await params;

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, auth.orgId, async (container) => {
    try {
      const body = await request.json() as Partial<UpdateProviderConnectionInput>;
      const provider = await updateProviderConnection(
        container.repositories.organizationAi,
        auth.orgId,
        providerId,
        {
          label: body.label,
          isActive: body.isActive,
          config: body.config,
        },
      );
      return NextResponse.json({ provider });
    } catch (error) {
      return errorResponse(error);
    }
  });
}

export async function DELETE(request: Request, { params }: RouteParams) {
  const auth = await requireAiAdmin(request, params);
  if (auth instanceof NextResponse) return auth;
  const { providerId } = await params;

  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, auth.orgId, async (container) => {
    try {
      await deleteProviderConnection(container.repositories.organizationAi, auth.orgId, providerId);
      return NextResponse.json({ success: true });
    } catch (error) {
      return errorResponse(error);
    }
  });
}
