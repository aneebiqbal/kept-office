import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { greeting, getWorkDate, getWeekStart, formatWeekRange, isWeekday } from "@/lib/dates";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { TodayClient } from "./today-client";
import { ExecutionEscalationService } from "@/application/execution-escalation-service";
import type { EscalationLevel } from "@/application/execution-access-policy";
import { isManager } from "@/application/authorization";

export default async function TodayPage() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  const orgId = authUser.organization.id;
  const rawCookie = sessionCookie ?? null;

  return withContainer(() => rawCookie, orgId, async (container) => {
    const { repositories } = container;

    const timezone = authUser.organization.timezone;
    const workDate = getWorkDate(timezone);
    const weekStart = getWeekStart(timezone);
    const todayIsWeekday = isWeekday(workDate);

    await repositories.tasks.activateDueForAssignee(authUser.person.id, weekStart);

    const userTasks = await repositories.tasks.getByAssignee(authUser.person.id);

    const taskIds = userTasks.map((t) => t.id);
    const projectIds = [...new Set(userTasks.map((t) => t.projectId))];
    const assigneeIds = [...new Set(userTasks.map((t) => t.assignedTo))];

    const [taskStates, blockerMap, projectsMap, peopleMap, todayUpdates] = await Promise.all([
      repositories.tasks.getStatesByTaskIds(taskIds),
      repositories.blockers.getByTaskIds(taskIds),
      repositories.projects.getByIds(projectIds),
      repositories.people.getByIds(assigneeIds),
      repositories.taskUpdates.getByTaskIdsAndDate(taskIds, workDate),
    ]);

    const todayUpdateMap = new Map(todayUpdates.map((u) => [u.taskId, u]));

    const taskData = userTasks.map((task) => {
      const state = taskStates.get(task.id);
      const project = projectsMap.get(task.projectId);
      const todayUpdate = todayUpdateMap.get(task.id);
      const taskBlockers = blockerMap.get(task.id) ?? [];
      const openBlocker = taskBlockers.find((b) => b.status === "active");
      const assignee = peopleMap.get(task.assignedTo);

      return {
        id: task.id,
        projectId: task.projectId,
        title: task.title,
        priority: task.priority,
        status: state?.status ?? "active",
        projectName: project?.name ?? "Unknown",
        assigneeName: assignee?.name,
        hasUpdateToday: !!todayUpdate,
        lastUpdateNote: todayUpdate?.note ?? state?.lastUpdateNote ?? null,
        lastUpdateChoice: todayUpdate?.choice ?? null,
        dueDate: task.dueDate,
        plannedWeek: task.plannedWeek,
        requiresDailyUpdate: task.requiresDailyUpdate,
        openBlocker: openBlocker?.description ?? null,
        checklistTotal: task.checklist.length,
        checklistDone: task.checklist.filter((item) => item.done).length,
        source: task.source,
        startDate: task.startDate,
      };
    });

    // These four reads are independent, so run them concurrently. The
    // work-session lookup keeps its original error semantics: on failure it
    // yields no session and skips the unclosed-day lookup.
    const [colleaguesRaw, openCommitmentsRaw, workSessionResult, unreadNotifications] = await Promise.all([
      repositories.people.getByOrgId(orgId),
      repositories.commitments.getByOwnerId(authUser.person.id),
      (async () => {
        try {
          return { ok: true as const, session: await repositories.workSessions.getByPersonAndDate(authUser.person.id, workDate) };
        } catch {
          return { ok: false as const };
        }
      })(),
      repositories.notifications.getUnreadCount(authUser.person.id),
    ]);

    const colleagues = colleaguesRaw
      .filter((p) => p.active && p.id !== authUser.person.id)
      .map((p) => ({ id: p.id, name: p.name }));

    const openCommitments = openCommitmentsRaw.filter((c) => c.status === "open");
    const commitmentProjectIds = [...new Set(openCommitments.map((c) => c.projectId))];
    const commitmentProjectsMap = await repositories.projects.getByIds(commitmentProjectIds);
    const commitments = openCommitments.map((c) => ({
      id: c.id,
      text: c.text,
      projectName: commitmentProjectsMap.get(c.projectId)?.name ?? "Project",
      dueAt: c.dueAt ? c.dueAt.toISOString() : null,
    }));

    let session = null;
    let unclosedSessions: Array<{ workDate: string; sessionId: string }> = [];
    if (workSessionResult.ok) {
      const ws = workSessionResult.session;
      try {
        session = ws ? {
          id: ws.id,
          checkedInAt: ws.checkedInAt.toISOString(),
          dayClosedAt: ws.dayClosedAt?.toISOString() ?? null,
          checkedOutAt: ws.checkedOutAt?.toISOString() ?? null,
        } : null;
        if (!ws || !ws.dayClosedAt) {
          const unclosed = await repositories.workSessions.getUnclosedByPerson(authUser.person.id, workDate);
          unclosedSessions = unclosed.map((s) => ({ workDate: s.workDate, sessionId: s.id }));
        }
      } catch {
        session = null;
        unclosedSessions = [];
      }
    }

    // Evaluate escalations for developer's tasks
    let escalationWarnings: Array<{ taskId: string; title: string; escalationLevel: EscalationLevel; detail: string; dueAt: string | null }> = [];
    try {
      const escalationService = new ExecutionEscalationService(repositories);
      const escalations = await escalationService.evaluateOrg(orgId, timezone, {
        teamPersonIds: [authUser.person.id],
      });
      for (const task of userTasks) {
        const esc = escalations.get(task.id);
        if (esc && (esc.level === "CRITICAL" || esc.level === "URGENT" || esc.level === "ATTENTION")) {
          escalationWarnings.push({
            taskId: task.id,
            title: task.title,
            escalationLevel: esc.level,
            detail: esc.detail,
            dueAt: task.dueDate,
          });
        }
      }
    } catch {
      escalationWarnings = [];
    }

    return (
      <TodayClient
        userName={authUser.person.name}
        greeting={greeting(timezone)}
        workDate={workDate}
        timezone={timezone}
        weekLabel={formatWeekRange(weekStart)}
        isWeekday={todayIsWeekday}
        session={session}
        previousUnclosed={unclosedSessions}
        tasks={taskData}
        todayUpdatesMap={new Map(todayUpdates.map((u) => [u.taskId, {
          id: u.id,
          choice: u.choice,
          note: u.note ?? "",
          personId: u.personId,
          canEdit: u.personId === authUser.person.id || isManager(authUser.person),
          waitingOnType: u.waitingOnType ?? null,
          waitingOnPersonId: u.waitingOnPersonId ?? null,
        }]))}
        commitments={commitments}
        people={colleagues}
        unreadNotifications={unreadNotifications}
        escalationWarnings={escalationWarnings}
      />
    );
  });
}
