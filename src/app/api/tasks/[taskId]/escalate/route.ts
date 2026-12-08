import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { cookies } from "next/headers";
import { can } from "@/application/authorization";
import { ExecutionAccessPolicy } from "@/application/execution-access-policy";

export async function POST(
  request: Request,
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

    // Check escalation permission via access policy
    const policy = new ExecutionAccessPolicy(repositories);
    if (!await policy.canEscalateTask(
      { id: authUser.person.id, orgId: authUser.organization.id, role: authUser.person.role },
      task,
    )) {
      return Response.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const { level, reason, notifyAssignee, notifyLead } = body;

    // Record manual escalation
    await repositories.events.create({
      orgId,
      projectId: task.projectId,
      taskId,
      actorId: authUser.person.id,
      eventType: "TASK_ESCALATION_TRIGGERED",
      payload: {
        level,
        reason: reason ?? "MANUAL",
        manual: true,
        actorName: authUser.person.name,
      },
    });

    // Create notifications
    if (notifyAssignee !== false) {
      await repositories.notifications.create({
        orgId,
        personId: task.assignedTo,
        type: `ESCALATION_${level}`,
        title: `${level}: ${task.title}`,
        message: reason ?? `Escalated to ${level} by ${authUser.person.name}`,
        linkHref: `/tasks/${taskId}`,
      });
    }

    if (notifyLead && can(authUser.person, "task:edit_any")) {
      const teams = await repositories.teams.getByOrgId(orgId);
      for (const team of teams) {
        const members = await repositories.teamMembers.getByTeamId(team.id);
        if (members.some((m) => m.personId === task.assignedTo) && team.leadId) {
          await repositories.notifications.create({
            orgId,
            personId: team.leadId,
            type: `ESCALATION_${level}`,
            title: `${level}: ${task.title}`,
            message: `${authUser.person.name} escalated to ${level}`,
            linkHref: `/tasks/${taskId}`,
          });
          break;
        }
      }
    }

    return Response.json({ ok: true, level });
  });
}
