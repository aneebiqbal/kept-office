import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { ORGANIZATION_ROLES } from "@/domain/types";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ personId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  const { personId } = await params;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const targetPerson = await container.repositories.people.getById(personId);

      if (!targetPerson || targetPerson.orgId !== orgId) {
        return NextResponse.json({ error: "Person not found" }, { status: 404 });
      }

      const body = await request.json();
      const { role, active } = body;

      // Role change requires people:manage permission
      if (role && role !== targetPerson.role) {
        if (!can(authUser.person, "people:manage")) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        const validRoles = ORGANIZATION_ROLES;
        if (!validRoles.includes(role)) {
          return NextResponse.json({ error: "Invalid role" }, { status: 400 });
        }

        if (targetPerson.role === "owner" && role !== "owner") {
          const allPeople = await container.repositories.people.getByOrgId(orgId);
          const ownerCount = allPeople.filter((p) => p.role === "owner" && p.active).length;
          if (ownerCount <= 1) {
            return NextResponse.json({ error: "Cannot demote the last owner" }, { status: 409 });
          }
        }

        if (role === "owner" && authUser.person.role !== "owner") {
          return NextResponse.json({ error: "Only owners can assign owner role" }, { status: 403 });
        }

        await container.repositories.people.update(personId, { role });

        await container.repositories.events.create({
          orgId,
          projectId: null,
          taskId: null,
          actorId: authUser.person.id,
          eventType: "ROLE_CHANGED",
          payload: { personId, from: targetPerson.role, to: role },
        });
      }

      if (typeof active === "boolean" && active !== targetPerson.active) {
        if (!can(authUser.person, "people:manage")) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }

        if (!active && targetPerson.role === "owner") {
          const allPeople = await container.repositories.people.getByOrgId(orgId);
          const activeOwnerCount = allPeople.filter((p) => p.role === "owner" && p.active && p.id !== personId).length;
          if (activeOwnerCount === 0) {
            return NextResponse.json({ error: "Cannot deactivate the last owner" }, { status: 409 });
          }
        }

        await container.repositories.people.update(personId, { active });

        await container.repositories.events.create({
          orgId,
          projectId: null,
          taskId: null,
          actorId: authUser.person.id,
          eventType: "USER_DEACTIVATED",
          payload: { personId, active },
        });
      }

      const updated = await container.repositories.people.getById(personId);
      return NextResponse.json({ person: updated });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error(`PATCH /api/people/${personId} failed: ${message}`, error);
      return NextResponse.json({ error: "Failed to update person", detail: message }, { status: 500 });
    }
  });
}
