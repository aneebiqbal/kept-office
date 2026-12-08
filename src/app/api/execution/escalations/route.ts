import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { ExecutionEscalationService } from "@/application/execution-escalation-service";
import { seesAllOrgProjects } from "@/application/project-visibility";

/**
 * Get escalations scoped to the current user.
 *
 * - Admin/Manager: all org escalations
 * - Team Lead: direct reports' escalations
 * - Developer: own escalations only
 * - QA: QA-related escalations for assigned tasks
 */

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const { searchParams } = new URL(request.url);
  const levelFilter = searchParams.get("level"); // optional filter

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;
    const service = new ExecutionEscalationService(repositories);
    const role = authUser.person.role;

    // Determine scope. Fail closed: roles without org-wide visibility only
    // ever see their own tasks.
    const isOrgWide = seesAllOrgProjects(authUser.person);
    let teamPersonIds: string[] | undefined;

    if (role === "team_lead") {
      const teams = await repositories.teams.getByOrgId(orgId);
      const ledTeams = teams.filter((t) => t.leadId === authUser.person.id);
      const memberIds = new Set<string>();
      for (const team of ledTeams) {
        const members = await repositories.teamMembers.getByTeamId(team.id);
        members.forEach((m) => memberIds.add(m.personId));
      }
      teamPersonIds = Array.from(memberIds);
    } else if (!isOrgWide) {
      teamPersonIds = [authUser.person.id];
    }
    // Org-wide roles: no filter

    const escalations = await service.evaluateOrg(orgId, authUser.organization.timezone, {
      teamPersonIds,
    });

    // Build response with task details. Batch the task/project/people lookups
    // that previously ran once per escalation.
    const eligible = [...escalations].filter(
      ([, escalation]) =>
        escalation.level !== "NORMAL" &&
        (!levelFilter || escalation.level === levelFilter),
    );

    const tasksMap = await repositories.tasks.getByIds(eligible.map(([taskId]) => taskId));
    const projectIds = [...new Set([...tasksMap.values()].map((task) => task.projectId))];
    const assigneeIds = [...new Set([...tasksMap.values()].map((task) => task.assignedTo))];
    const [projectsMap, peopleMap] = await Promise.all([
      repositories.projects.getByIds(projectIds),
      repositories.people.getByIds(assigneeIds),
    ]);

    const results = [];
    for (const [taskId, escalation] of eligible) {
      const task = tasksMap.get(taskId);
      if (!task) continue;

      // Non-org-wide, non-team-lead roles only ever see their own tasks.
      if (!isOrgWide && role !== "team_lead" && task.assignedTo !== authUser.person.id) continue;

      const project = projectsMap.get(task.projectId);
      const assignee = peopleMap.get(task.assignedTo);

      // Get transition history
      const history = await repositories.events.getByTaskAndType(taskId, "TASK_ESCALATION_CHANGED");

      results.push({
        taskId,
        taskTitle: task.title,
        priority: task.priority,
        projectName: project?.name ?? "",
        assigneeName: assignee?.name ?? "",
        assigneeId: task.assignedTo,
        level: escalation.level,
        reason: escalation.reason,
        detail: escalation.detail,
        dueAt: task.dueDate,
        lastUpdateAt: task.startedAt?.toISOString() ?? null,
        history: history.slice(0, 5).map((h) => ({
          level: h.payload?.level,
          previousLevel: h.payload?.previousLevel,
          reason: h.payload?.reason,
          at: h.occurredAt,
        })),
      });
    }

    // Sort by severity
    const levelOrder = { CRITICAL: 0, URGENT: 1, ATTENTION: 2, REMINDER: 3 };
    results.sort((a, b) => (levelOrder[a.level as keyof typeof levelOrder] ?? 9) - (levelOrder[b.level as keyof typeof levelOrder] ?? 9));

    return Response.json({ escalations: results });
  });
}
