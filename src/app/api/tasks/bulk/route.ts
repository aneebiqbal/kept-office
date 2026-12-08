import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { TaskService } from "@/application/task-service";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";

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
      if (!can(authUser.person, "task:cancel")) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const body = await request.json();
      const { repositories } = container;
      const taskService = new TaskService(repositories, { useTransactions: true });

      // Cleanup path for projects imported by the old importer:
      // archive all auto-created imported work without touching knowledge.
      if (body.action === "archive_imported") {
        if (!body.projectId) {
          return NextResponse.json({ error: "projectId is required" }, { status: 400 });
        }
        const result = await taskService.archiveImportedTasks(orgId, body.projectId, authUser.person.id);
        if (!result.ok) {
          return NextResponse.json({ error: result.error }, { status: 400 });
        }
        return NextResponse.json(result.value);
      }

      if (!Array.isArray(body.taskIds) || body.taskIds.length === 0) {
        return NextResponse.json({ error: "taskIds are required" }, { status: 400 });
      }
      if (!["cancel", "complete", "move_next_week", "reassign"].includes(body.action)) {
        return NextResponse.json({ error: `Unknown action: ${body.action}` }, { status: 400 });
      }
      if (body.action === "reassign" && !body.reassignTo) {
        return NextResponse.json({ error: "reassignTo is required" }, { status: 400 });
      }

      const result = await taskService.bulkApply({
        orgId,
        taskIds: body.taskIds,
        action: body.action,
        actorId: authUser.person.id,
        reassignTo: body.reassignTo,
      });

      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 400 });
      }
      return NextResponse.json(result.value);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Bulk action failed" },
        { status: 500 },
      );
    }
  });
}
