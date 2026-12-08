import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { ProjectAssignmentService } from "@/application/project-assignment-service";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { projectId } = await params;

      if (!can(authUser.person, "project:assign_team")) {
        return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
      }

      const body = await request.json();
      const { ownerId, contributorIds } = body;

      if (!ownerId) {
        return NextResponse.json({ error: "Primary owner is required" }, { status: 400 });
      }

      const { repositories } = container;
      const assignmentService = new ProjectAssignmentService(repositories, { useTransactions: true });

      const result = await assignmentService.assignTeam({
        orgId,
        projectId,
        ownerId,
        contributorIds: Array.isArray(contributorIds) ? contributorIds : [],
        actorId: authUser.person.id,
      });

      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }

      return NextResponse.json(result.value);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to assign team" },
        { status: 500 },
      );
    }
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { projectId } = await params;
      const { repositories } = container;
      const assignmentService = new ProjectAssignmentService(repositories, { useTransactions: true });

      const project = await repositories.projects.getById(projectId);
      if (!project || project.orgId !== orgId) {
        return NextResponse.json({ error: "Project not found" }, { status: 404 });
      }

      const team = await assignmentService.getProjectTeam(orgId, projectId);
      return NextResponse.json(team);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to load team" },
        { status: 500 },
      );
    }
  });
}
