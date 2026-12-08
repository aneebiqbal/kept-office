import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { isManager } from "@/application/authorization";
import { seesAllOrgProjects } from "@/application/project-visibility";
import { WeeklyPlanService } from "@/application/weekly-plan-service";
import { getWorkDate, getWeekStart, formatWeekRange, addWeeks } from "@/lib/dates";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { WeeklyPlanClient } from "./weekly-plan-client";

export default async function WeeklyPlanPage({
  searchParams,
}: {
  searchParams: Promise<{ week?: string }>;
}) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  if (!isManager(authUser.person)) {
    redirect("/today");
  }

  const params = await searchParams;
  const orgId = authUser.organization.id;
  const timezone = authUser.organization.timezone;
  const isTeamLead = authUser.person.role === "team_lead";
  const isFullAdmin = seesAllOrgProjects(authUser.person);

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;

    const currentWeek = getWeekStart(timezone);
    const weekStart = params.week && /^\d{4}-\d{2}-\d{2}$/.test(params.week) ? params.week : currentWeek;

    const planService = new WeeklyPlanService(repositories, { useTransactions: true });
    const board = await planService.getWeekBoard(orgId, weekStart, timezone);

    const allProjects = await repositories.projects.getByOrgId(orgId);
    const people = (await repositories.people.getByOrgId(orgId)).filter((p) => p.active);

    // For Team Leads, scope to their team's members
    let teamMemberIds: Set<string> | null = null;
    if (isTeamLead && !isFullAdmin) {
      const teams = await repositories.teams.getByOrgId(orgId);
      const ledTeams = teams.filter((t) => t.leadId === authUser.person.id);
      teamMemberIds = new Set<string>();
      for (const team of ledTeams) {
        const members = await repositories.teamMembers.getByTeamId(team.id);
        members.forEach((m) => teamMemberIds!.add(m.personId));
      }
    }

    const filteredPeople = teamMemberIds
      ? people.filter((p) => teamMemberIds!.has(p.id))
      : people;

    const projects = allProjects
      .filter((p) => p.status === "active")
      .map((p) => ({ id: p.id, name: p.name }));
    const filteredBoard = teamMemberIds
      ? board.people.filter((p) => teamMemberIds!.has(p.id))
      : board.people;

    const workDate = getWorkDate(timezone);

    return (
      <WeeklyPlanClient
        weekStart={weekStart}
        currentWeek={currentWeek}
        prevWeek={addWeeks(weekStart, -1)}
        nextWeek={addWeeks(weekStart, 1)}
        weekLabel={formatWeekRange(weekStart)}
        isCurrentWeek={weekStart === currentWeek}
        workDate={workDate}
        planStatus={board.plan?.status ?? null}
        isTeamLeadScoped={isTeamLead && !isFullAdmin}
        people={filteredPeople.map((p) => ({ id: p.id, name: p.name, role: p.role }))}
        projects={projects}
        board={filteredBoard.map((person) => ({
          personId: person.id,
          personName: person.name,
          role: person.role,
          tasks: person.tasks.map(({ task, status }) => ({
            id: task.id,
            projectId: task.projectId,
            projectName: projects.find((p) => p.id === task.projectId)?.name ?? "Project",
            title: task.title,
            status,
            priority: task.priority,
            dueDate: task.dueDate,
            source: task.source,
          })),
        }))}
      />
    );
  });
}
