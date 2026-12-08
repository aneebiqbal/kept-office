import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import type {
  ClientCommunicationTone,
  ClientPreferredDetail,
  ClientTechnicalLevel,
} from "@/domain/clients/client";

const TONES: ClientCommunicationTone[] = [
  "professional",
  "friendly",
  "formal",
  "conversational",
  "direct",
];
const DETAILS: ClientPreferredDetail[] = ["concise", "balanced", "detailed"];
const TECHNICAL_LEVELS: ClientTechnicalLevel[] = [
  "non-technical",
  "moderate",
  "technical",
];

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ clientId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { clientId } = await params;
  const orgId = authUser.organization.id;

  return withContainer(() => cookieStore.get("kept_session")?.value ?? null, orgId, async (container) => {
    const client = await container.repositories.clients.getById(clientId);
    if (!client || client.orgId !== orgId) {
      return NextResponse.json({ error: "Client not found" }, { status: 404 });
    }
    return NextResponse.json({ client });
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ clientId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!can(authUser.person, "client:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { clientId } = await params;
  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const existing = await container.repositories.clients.getById(clientId);
      if (!existing || existing.orgId !== orgId) {
        return NextResponse.json({ error: "Client not found" }, { status: 404 });
      }

      const body = await request.json();
      const patch: Record<string, unknown> = {};

      if (typeof body.communicationTone === "string") {
        if (!TONES.includes(body.communicationTone as ClientCommunicationTone)) {
          return NextResponse.json({ error: "Invalid communication tone" }, { status: 400 });
        }
        patch.communicationTone = body.communicationTone;
      }
      if (typeof body.preferredDetail === "string") {
        if (!DETAILS.includes(body.preferredDetail as ClientPreferredDetail)) {
          return NextResponse.json({ error: "Invalid preferred detail" }, { status: 400 });
        }
        patch.preferredDetail = body.preferredDetail;
      }
      if (typeof body.technicalLevel === "string") {
        if (!TECHNICAL_LEVELS.includes(body.technicalLevel as ClientTechnicalLevel)) {
          return NextResponse.json({ error: "Invalid technical level" }, { status: 400 });
        }
        patch.technicalLevel = body.technicalLevel;
      }
      if (typeof body.preferredLanguage === "string" && body.preferredLanguage.trim()) {
        patch.preferredLanguage = body.preferredLanguage.trim().slice(0, 16);
      }
      if (typeof body.terminologyNotes === "string") {
        patch.terminologyNotes = body.terminologyNotes.slice(0, 2000);
      }
      if (typeof body.communicationNotes === "string") {
        patch.communicationNotes = body.communicationNotes.slice(0, 2000);
      }

      if (Object.keys(patch).length === 0) {
        return NextResponse.json({ error: "No valid fields to update" }, { status: 400 });
      }

      const client = await container.repositories.clients.update(clientId, patch);
      return NextResponse.json({ client });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to update client" },
        { status: 500 },
      );
    }
  });
}
