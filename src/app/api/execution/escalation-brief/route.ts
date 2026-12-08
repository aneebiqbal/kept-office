import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { cookies } from "next/headers";
import { isManager } from "@/application/authorization";
import { seesAllOrgProjects } from "@/application/project-visibility";
import { ExecutionEscalationService } from "@/application/execution-escalation-service";
import { aiFailureResponse } from "@/lib/ai/ai-errors";

/**
 * Generate a daily escalation brief for Admin/Team Lead.
 * Uses deterministic escalation facts as input to LongCat.
 * AI only summarizes — it never decides severity.
 */

export async function GET() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser || !isManager(authUser.person)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories, aiService } = container;
    const role = authUser.person.role;

    const service = new ExecutionEscalationService(repositories);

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
    }

    const escalations = await service.evaluateOrg(orgId, authUser.organization.timezone, {
      teamPersonIds,
    });

    const items = [];
    for (const [taskId, escalation] of escalations) {
      if (escalation.level === "NORMAL") continue;

      const task = await repositories.tasks.getById(taskId);
      if (!task) continue;

      const project = await repositories.projects.getById(task.projectId);
      const assignee = await repositories.people.getById(task.assignedTo);

      items.push({
        taskTitle: task.title,
        escalationLevel: escalation.level,
        reason: escalation.reason,
        detail: escalation.detail,
        assigneeName: assignee?.name ?? "Unknown",
        projectName: project?.name ?? "",
      });
    }

    let brief;
    try {
      brief = await aiService.generateEscalationBrief({
        items,
        scope: seesAllOrgProjects(authUser.person) ? "admin" : "team_lead",
      });
    } catch (error) {
      return aiFailureResponse(error);
    }

    return Response.json({
      brief: brief.brief,
      itemCount: items.length,
      generatedAt: new Date().toISOString(),
    });
  });
}
