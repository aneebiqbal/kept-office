import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { canManageTeam } from "@/application/authorization";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ teamId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canManageTeam(authUser.person)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { teamId } = await params;
      const team = await container.repositories.teams.getById(teamId);

      if (!team || team.orgId !== orgId) {
        return NextResponse.json({ error: "Team not found" }, { status: 404 });
      }

      const body = await request.json();
      const { name, leadId } = body;

      const updated = await container.repositories.teams.update(teamId, {
        name: name?.trim() ?? undefined,
        leadId: leadId !== undefined ? leadId : undefined,
      });

      return NextResponse.json({ team: updated });
    } catch {
      return NextResponse.json({ error: "Failed to update team" }, { status: 500 });
    }
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ teamId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!canManageTeam(authUser.person)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { teamId } = await params;
      const team = await container.repositories.teams.getById(teamId);

      if (!team || team.orgId !== orgId) {
        return NextResponse.json({ error: "Team not found" }, { status: 404 });
      }

      await container.repositories.teams.archive(teamId);
      return NextResponse.json({ success: true });
    } catch {
      return NextResponse.json({ error: "Failed to archive team" }, { status: 500 });
    }
  });
}
