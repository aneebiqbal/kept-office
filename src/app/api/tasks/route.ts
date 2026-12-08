import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { TaskService } from "@/application/task-service";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { TASK_TYPES } from "@/domain/tasks/task";
import { getWorkDate, isWeekday } from "@/lib/dates";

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
      if (!can(authUser.person, "task:create")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const body = await request.json();
      const {
        projectId, assignedTo, title, context, type, priority,
        requiresDailyUpdate, source, plannedWeek, dueDate, startDate,
        forcePlanned,
      } = body;

      if (!projectId || !assignedTo || !title?.trim()) {
        return NextResponse.json(
          { error: "Project, developer, and task title are required" },
          { status: 400 },
        );
      }

      const { repositories } = container;
      const taskService = new TaskService(repositories, { useTransactions: true });

      const result = await taskService.createTask({
        orgId,
        projectId,
        assignedTo,
        createdBy: authUser.person.id,
        title: String(title).trim(),
        context: context ?? null,
        type: TASK_TYPES.includes(type) ? type : "feature",
        priority: (priority ? String(priority).toLowerCase() : "normal") as "low" | "normal" | "high" | "urgent",
        requiresDailyUpdate: requiresDailyUpdate ?? true,
        source: source ?? "manual",
        plannedWeek: plannedWeek ?? null,
        dueDate: dueDate ?? null,
        startDate: startDate ?? null,
        forcePlanned: forcePlanned ?? false,
        timezone: authUser.organization.timezone,
      });

      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }

      const workDate = getWorkDate(authUser.organization.timezone);
      const todayIsWeekday = isWeekday(workDate);
      const assignedPerson = await repositories.people.getById(assignedTo);
      const project = await repositories.projects.getById(projectId);
      const isHighPriority = priority === "high" || priority === "urgent";

      if (assignedPerson && project && todayIsWeekday) {
        await repositories.notifications.create({
          orgId,
          personId: assignedTo,
          type: "TASK_ASSIGNED",
          title: "New task assigned",
          message: `${project.name}: ${title.trim()}${dueDate ? ` · Due ${dueDate}` : ""}· Assigned by ${authUser.person.name}`,
          linkHref: `/tasks/${result.value.id}`,
        });

        if (isHighPriority) {
          await repositories.notifications.create({
            orgId,
            personId: assignedTo,
            type: "ADMIN_MESSAGE",
            title: isHighPriority ? "Urgent assignment" : "High priority assignment",
            message: `"${title.trim()}" on ${project.name} needs your attention.`,
            linkHref: `/tasks/${result.value.id}`,
          });
        }
      }

      return NextResponse.json({ task: result.value }, { status: 201 });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to create task" },
        { status: 500 },
      );
    }
  });
}
