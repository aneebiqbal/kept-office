import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { TaskService } from "@/application/task-service";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { canSeeProject, seesAllOrgProjects } from "@/application/project-visibility";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ taskId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { taskId } = await params;
      const body = await request.json();
      const { action } = body;
      const isManager = can(authUser.person, "task:edit_any");

      const { repositories } = container;
      const taskService = new TaskService(repositories, { useTransactions: true });

      const task = await repositories.tasks.getById(taskId);
      if (!task || task.orgId !== orgId) {
        return NextResponse.json({ error: "Task not found" }, { status: 404 });
      }

      // Developers may only act on their own tasks; managers may act on any
      if (!isManager && task.assignedTo !== authUser.person.id) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      let result;
      switch (action) {
        case "update": {
          if (!isManager) {
            // Developers can only edit context/checklist on their own tasks
            result = await taskService.updateTask(orgId, taskId, {
              context: body.context ?? undefined,
              checklist: body.checklist ?? undefined,
            }, authUser.person.id);
          } else {
            result = await taskService.updateTask(orgId, taskId, {
              title: body.title,
              context: body.context,
              priority: body.priority ? (String(body.priority).toLowerCase() as "low" | "normal" | "high" | "urgent") : undefined,
              type: body.type,
              requiresDailyUpdate: body.requiresDailyUpdate,
              dueDate: body.dueDate,
              startDate: body.startDate,
              plannedWeek: body.plannedWeek,
              checklist: body.checklist,
            }, authUser.person.id);
          }
          break;
        }
        case "reassign": {
          if (!isManager) {
            return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
          }
          if (!body.assignedTo) {
            return NextResponse.json({ error: "assignedTo is required" }, { status: 400 });
          }
          result = await taskService.reassignTask(orgId, taskId, body.assignedTo, authUser.person.id);
          break;
        }
        case "complete": {
          result = await taskService.completeTask(orgId, taskId, authUser.person.id);
          break;
        }
        case "cancel": {
          if (!isManager) {
            return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
          }
          result = await taskService.cancelTask(orgId, taskId, authUser.person.id, body.reason);
          break;
        }
        case "reopen": {
          if (!isManager) {
            return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
          }
          result = await taskService.reopenTask(orgId, taskId, authUser.person.id);
          break;
        }
        case "toggle_checklist_item": {
          if (!body.itemId) {
            return NextResponse.json({ error: "itemId is required" }, { status: 400 });
          }
          result = await taskService.toggleChecklistItem(
            orgId, taskId, body.itemId, Boolean(body.done), authUser.person.id,
          );
          break;
        }
        case "add_checklist_item": {
          if (!body.text?.trim()) {
            return NextResponse.json({ error: "text is required" }, { status: 400 });
          }
          result = await taskService.addChecklistItem(orgId, taskId, body.text.trim(), authUser.person.id);
          break;
        }
        case "link_client_message": {
          if (!body.messageId) {
            return NextResponse.json({ error: "messageId is required" }, { status: 400 });
          }
          result = await taskService.linkClientMessage(orgId, taskId, body.messageId, authUser.person.id);
          break;
        }
        case "link_context": {
          if (!body.label?.trim()) {
            return NextResponse.json({ error: "label is required" }, { status: 400 });
          }
          result = await taskService.addContextLink(
            orgId, taskId, body.kind ?? "url", body.label.trim(), body.targetId ?? null, body.url ?? null, authUser.person.id,
          );
          break;
        }
        default:
          return NextResponse.json({ error: `Unknown action: ${action}` }, { status: 400 });
      }

      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      return NextResponse.json({ task: result.value });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to update task" },
        { status: 500 },
      );
    }
  });
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ taskId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { taskId } = await params;
      const { repositories } = container;

      const task = await repositories.tasks.getById(taskId);
      if (!task || task.orgId !== orgId) {
        return NextResponse.json({ error: "Task not found" }, { status: 404 });
      }
      if (!seesAllOrgProjects(authUser.person)) {
        const project = await repositories.projects.getById(task.projectId);
        const hasAccess = project
          ? await canSeeProject(repositories, {
              id: authUser.person.id,
              role: authUser.person.role,
              orgId,
            }, project)
          : false;
        if (!hasAccess) {
          return NextResponse.json({ error: "Task not found" }, { status: 404 });
        }
      }

      const state = await repositories.tasks.getState(taskId);
      const updates = await repositories.taskUpdates.getByTaskId(taskId);
      const links = await repositories.taskContextLinks.getByTask(taskId);

      return NextResponse.json({ task, state, updates, links });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to load task" },
        { status: 500 },
      );
    }
  });
}
