import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { canManageTeam } from "@/application/authorization";

export async function POST(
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
      const { personId } = body;

      if (!personId) {
        return NextResponse.json({ error: "personId is required" }, { status: 400 });
      }

      const person = await container.repositories.people.getById(personId);
      if (!person || person.orgId !== orgId) {
        return NextResponse.json({ error: "Person not found" }, { status: 404 });
      }

      await container.repositories.teamMembers.create({ teamId, personId });
      return NextResponse.json({ success: true }, { status: 201 });
    } catch {
      return NextResponse.json({ error: "Failed to add member" }, { status: 500 });
    }
  });
}

export async function DELETE(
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
      const { personId } = body;

      if (!personId) {
        return NextResponse.json({ error: "personId is required" }, { status: 400 });
      }

      await container.repositories.teamMembers.remove(teamId, personId);
      return NextResponse.json({ success: true });
    } catch {
      return NextResponse.json({ error: "Failed to remove member" }, { status: 500 });
    }
  });
}
