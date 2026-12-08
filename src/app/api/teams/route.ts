import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { canManageTeam } from "@/application/authorization";

export async function GET() {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const teams = await container.repositories.teams.getByOrgId(orgId);
      const teamsWithMembers = await Promise.all(
        teams.map(async (team) => {
          const members = await container.repositories.teamMembers.getMembersWithInfo(team.id);
          return { ...team, members };
        }),
      );
      return NextResponse.json({ teams: teamsWithMembers });
    } catch {
      return NextResponse.json({ error: "Failed to fetch teams" }, { status: 500 });
    }
  });
}

export async function POST(request: Request) {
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
      const body = await request.json();
      const { name, leadId, memberIds } = body;

      if (!name?.trim()) {
        return NextResponse.json({ error: "Team name is required" }, { status: 400 });
      }

      const team = await container.repositories.teams.create({
        orgId,
        name: name.trim(),
        leadId: leadId ?? null,
      });

      if (memberIds && Array.isArray(memberIds)) {
        for (const personId of memberIds) {
          await container.repositories.teamMembers.create({
            teamId: team.id,
            personId,
          });
        }
      }

      return NextResponse.json({ team }, { status: 201 });
    } catch {
      return NextResponse.json({ error: "Failed to create team" }, { status: 500 });
    }
  });
}
