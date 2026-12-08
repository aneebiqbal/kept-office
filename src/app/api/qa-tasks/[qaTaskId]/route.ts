import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { seesAllOrgProjects } from "@/application/project-visibility";
export async function GET(_request: Request, { params }: { params: Promise<{ qaTaskId: string }> }) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { qaTaskId } = await params;
      const { repositories } = container;

      const qaTask = await repositories.qaTasks.getById(qaTaskId);
      if (!qaTask || qaTask.orgId !== orgId) {
        return NextResponse.json({ error: "QA task not found" }, { status: 404 });
      }

      const role = authUser.person.role;
      const isAssignee = qaTask.assignedTo === authUser.person.id;
      const isCreator = qaTask.createdBy === authUser.person.id;
      const isAllOrg = seesAllOrgProjects(authUser.person);

      // QA can only view their own assigned tasks
      if (role === "qa" && !isAssignee) {
        return NextResponse.json({ error: "QA task not found" }, { status: 404 });
      }

      // Admin/Owner/Manager can view all
      if (isAllOrg || isAssignee || isCreator) {
        const project = await repositories.projects.getById(qaTask.projectId);
        const sourceTask = await repositories.tasks.getById(qaTask.sourceTaskId);
        const assignee = await repositories.people.getById(qaTask.assignedTo);
        const creator = await repositories.people.getById(qaTask.createdBy);
        return NextResponse.json({
          qaTask: {
            ...qaTask,
            projectName: project?.name ?? "Unknown",
            sourceTaskTitle: sourceTask?.title ?? "Unknown",
            assigneeName: assignee?.name ?? "Unknown",
            creatorName: creator?.name ?? "Unknown",
          },
        });
      }

      // Team Lead: can view if they created it or if it involves their team
      const teams = await repositories.teams.getByOrgId(orgId);
      const ledTeams = teams.filter((t) => t.leadId === authUser.person.id);
      const teamMemberIds = new Set<string>();
      for (const team of ledTeams) {
        const members = await repositories.teamMembers.getByTeamId(team.id);
        members.forEach((m) => teamMemberIds.add(m.personId));
      }

      if (teamMemberIds.has(qaTask.assignedTo) || teamMemberIds.has(qaTask.createdBy)) {
        const project = await repositories.projects.getById(qaTask.projectId);
        const sourceTask = await repositories.tasks.getById(qaTask.sourceTaskId);
        const assignee = await repositories.people.getById(qaTask.assignedTo);
        const creator = await repositories.people.getById(qaTask.createdBy);
        return NextResponse.json({
          qaTask: {
            ...qaTask,
            projectName: project?.name ?? "Unknown",
            sourceTaskTitle: sourceTask?.title ?? "Unknown",
            assigneeName: assignee?.name ?? "Unknown",
            creatorName: creator?.name ?? "Unknown",
          },
        });
      }

      return NextResponse.json({ error: "QA task not found" }, { status: 404 });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to load QA task" },
        { status: 500 },
      );
    }
  });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ qaTaskId: string }> }) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { qaTaskId } = await params;
      const body = await request.json();
      const { status, note } = body;

      if (!status || !["in_progress", "changes_requested", "passed", "cancelled"].includes(status)) {
        return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      }

      const { repositories } = container;

      const qaTask = await repositories.qaTasks.getById(qaTaskId);
      if (!qaTask || qaTask.orgId !== orgId) {
        return NextResponse.json({ error: "QA task not found" }, { status: 404 });
      }

      const isAssignee = qaTask.assignedTo === authUser.person.id;
      const isCreator = qaTask.createdBy === authUser.person.id;
      const isManager = seesAllOrgProjects(authUser.person);
      if (!isAssignee && !isCreator && !isManager) {
        return NextResponse.json({ error: "Only the QA assignee, creator, or manager can update this" }, { status: 403 });
      }

      if (status === "changes_requested" && !note?.trim()) {
        return NextResponse.json({ error: "Add what needs fixing" }, { status: 400 });
      }

      const extra: Record<string, unknown> = {};
      if (status === "in_progress") extra.startedAt = new Date();
      if (status === "changes_requested") extra.changesRequestedAt = new Date();
      if (status === "passed") extra.passedAt = new Date();
      if (status === "passed") extra.completedAt = new Date();

      const updated = await repositories.qaTasks.updateStatus(qaTaskId, status, extra);

      const eventMap: Record<string, string> = {
        in_progress: "QA_STARTED",
        changes_requested: "QA_CHANGES_REQUESTED",
        passed: "QA_PASSED",
      };

      if (eventMap[status]) {
        await repositories.events.create({
          orgId,
          projectId: qaTask.projectId,
          taskId: qaTask.sourceTaskId,
          actorId: authUser.person.id,
          eventType: eventMap[status] as "QA_STARTED" | "QA_CHANGES_REQUESTED" | "QA_PASSED",
          payload: { qaTaskId, note: note ?? null },
        });
      }

      if (status === "changes_requested" || status === "passed") {
        await repositories.notifications.create({
          orgId,
          personId: qaTask.createdBy,
          type: status === "passed" ? "QA_PASSED" : "QA_CHANGES_REQUESTED",
          title: status === "passed" ? "QA passed" : "QA changes requested",
          message: note ?? (status === "passed" ? "QA passed" : "Changes requested"),
          linkHref: `/tasks/${qaTask.sourceTaskId}`,
        });
      }

      return NextResponse.json({ qaTask: updated });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to update QA task" },
        { status: 500 },
      );
    }
  });
}
