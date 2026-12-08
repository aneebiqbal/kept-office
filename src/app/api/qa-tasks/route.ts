import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { seesAllOrgProjects } from "@/application/project-visibility";
import type { Person } from "@/domain/organization/organization";

export async function GET() {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { repositories } = container;
      const role = authUser.person.role;

      // QA: only tasks assigned to them
      if (role === "qa") {
        const qaTasks = await repositories.qaTasks.getByAssignee(authUser.person.id);
        return NextResponse.json({ qaTasks });
      }

      // Admin/Owner/Manager: all org QA tasks
      if (seesAllOrgProjects(authUser.person)) {
        const qaTasks = await repositories.qaTasks.getByOrg(orgId);
        return NextResponse.json({ qaTasks });
      }

      // Team Lead: tasks they created + tasks for their team's source tasks
      const allQaTasks = await repositories.qaTasks.getByOrg(orgId);
      const teams = await repositories.teams.getByOrgId(orgId);
      const ledTeams = teams.filter((t) => t.leadId === authUser.person.id);
      const teamMemberIds = new Set<string>();
      for (const team of ledTeams) {
        const members = await repositories.teamMembers.getByTeamId(team.id);
        members.forEach((m) => teamMemberIds.add(m.personId));
      }

      const filtered = allQaTasks.filter((qaTask) =>
        qaTask.createdBy === authUser.person.id ||
        teamMemberIds.has(qaTask.assignedTo) ||
        teamMemberIds.has(qaTask.createdBy)
      );
      return NextResponse.json({ qaTasks: filtered });
    } catch {
      return NextResponse.json({ error: "Failed to fetch QA tasks" }, { status: 500 });
    }
  });
}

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
      const body = await request.json();
      const { projectId, sourceTaskId, assignedTo, message, deadlineAt } = body;

      if (!projectId || !sourceTaskId || !assignedTo || !message?.trim()) {
        return NextResponse.json({ error: "Project, source task, QA assignee, and message are required" }, { status: 400 });
      }

      const { repositories } = container;

      const task = await repositories.tasks.getById(sourceTaskId);
      if (!task || task.orgId !== orgId) {
        return NextResponse.json({ error: "Source task not found" }, { status: 404 });
      }

      const person = authUser.person as unknown as Person;
      const isProjectMember = can(person, "task:assign_qa") || task.assignedTo === authUser.person.id;
      if (!isProjectMember) {
        const assignments = await repositories.projectAssignments.getByPerson(authUser.person.id);
        if (!assignments.some((a) => a.projectId === projectId)) {
          return NextResponse.json({ error: "You can only send your own assigned tasks to QA" }, { status: 403 });
        }
      }

      if (assignedTo === authUser.person.id) {
        return NextResponse.json({ error: "You cannot assign QA to yourself" }, { status: 400 });
      }

      const qaAssignee = await repositories.people.getById(assignedTo);
      const validQaRoles = ["qa", "owner", "ceo", "admin", "manager", "team_lead"];
      if (!qaAssignee || !validQaRoles.includes(qaAssignee.role)) {
        return NextResponse.json({ error: "QA assignee must be a QA, team lead, or admin user" }, { status: 400 });
      }

      // Prevent duplicate active QA for same source task + assignee
      const existingForSource = await repositories.qaTasks.getBySourceTask(sourceTaskId);
      const alreadyActive = existingForSource.some(
        (q) => q.assignedTo === assignedTo && (q.status === "pending" || q.status === "in_progress"),
      );
      if (alreadyActive) {
        return NextResponse.json({ error: "An active QA task already exists for this source task and assignee" }, { status: 409 });
      }

      const qaTask = await repositories.qaTasks.create({
        orgId,
        projectId,
        sourceTaskId,
        createdBy: authUser.person.id,
        assignedTo,
        message: message.trim(),
        deadlineAt: deadlineAt ? new Date(deadlineAt) : null,
      });

      await repositories.events.create({
        orgId,
        projectId,
        taskId: sourceTaskId,
        actorId: authUser.person.id,
        eventType: "QA_ASSIGNED",
        payload: { qaTaskId: qaTask.id, assignedTo, message: message.trim() },
      });

      await repositories.tasks.markSubmitted(sourceTaskId);
      await repositories.events.create({
        orgId,
        projectId,
        taskId: sourceTaskId,
        actorId: authUser.person.id,
        eventType: "TASK_SUBMITTED",
        payload: { qaTaskId: qaTask.id },
      });

      await repositories.notifications.create({
        orgId,
        personId: assignedTo,
        type: "QA_ASSIGNED",
        title: "QA assigned",
        message: `${task.title}${deadlineAt ? ` · Due ${new Date(deadlineAt).toLocaleDateString()}` : ""}`,
        linkHref: `/tasks/${sourceTaskId}`,
      });

      return NextResponse.json({ qaTask }, { status: 201 });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to create QA task" },
        { status: 500 },
      );
    }
  });
}
