import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { cookies } from "next/headers";

export async function POST(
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

    if (task.assignedTo === authUser.person.id) {
      await repositories.tasks.markSeen(taskId, authUser.person.id);
      await repositories.events.create({
        orgId,
        projectId: task.projectId,
        taskId,
        actorId: authUser.person.id,
        eventType: "TASK_VIEWED",
        payload: {},
      });
    }

    return Response.json({ ok: true });
  });
}
