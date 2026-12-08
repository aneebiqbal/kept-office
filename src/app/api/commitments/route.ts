import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { canSeeProject, seesAllOrgProjects } from "@/application/project-visibility";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { repositories, applicationService } = container;

      const body = await request.json();
      const { projectId, text, dueAt, taskId, sourceMessageId } = body;

      if (!projectId || !text) {
        return NextResponse.json({ error: "Project ID and text are required" }, { status: 400 });
      }

      const project = await repositories.projects.getById(projectId);
      if (!project || project.orgId !== orgId) {
        return NextResponse.json({ error: "Project not found or you don't have access" }, { status: 404 });
      }

      // Enforce project-level visibility for developers/QA
      const canManage = seesAllOrgProjects(authUser.person);
      if (!canManage) {
        const hasAccess = await canSeeProject(repositories, {
          id: authUser.person.id,
          role: authUser.person.role,
          orgId,
        }, project);
        if (!hasAccess) {
          return NextResponse.json({ error: "Project not found or you don't have access" }, { status: 404 });
        }
      }

      const result = await applicationService.confirmCommitment({
        orgId,
        projectId,
        taskId: taskId ?? null,
        ownerId: authUser.person.id,
        text,
        dueAt: dueAt ? new Date(dueAt) : null,
        sourceMessageId: sourceMessageId ?? null,
      });

      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }

      return NextResponse.json({ id: result.value.id }, { status: 201 });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to create commitment" },
        { status: 500 },
      );
    }
  });
}
