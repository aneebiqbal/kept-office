import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { cookies } from "next/headers";
import { can } from "@/application/authorization";
import { canSeeProject } from "@/application/project-visibility";
import { ExecutionSnapshotService } from "@/application/execution-snapshot-service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ taskId: string }> },
) {
  const { taskId } = await params;
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;
    const task = await repositories.tasks.getById(taskId);
    if (!task || task.orgId !== orgId) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }

    const canManage = can(authUser.person, "task:edit_any");
    const isAssignee = task.assignedTo === authUser.person.id;
    const project = await repositories.projects.getById(task.projectId);
    if (!project) {
      return Response.json({ error: "Not found" }, { status: 404 });
    }
    const hasAccess = canManage || isAssignee || (await canSeeProject(repositories, {
      id: authUser.person.id,
      role: authUser.person.role,
      orgId,
    }, project));
    if (!hasAccess) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const service = new ExecutionSnapshotService(repositories);
    const timeline = await service.getTaskTimeline(orgId, taskId);

    return Response.json({ timeline });
  });
}
