import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { aiFailureResponse } from "@/lib/ai/ai-errors";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!can(authUser.person, "ai:use")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    const { repositories, aiService } = container;

    const body = await request.json();
    const { taskId } = body;

    const task = await repositories.tasks.getById(taskId);
    if (!task || task.orgId !== orgId) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    const updates = await repositories.taskUpdates.getByTaskId(taskId);
    const project = await repositories.projects.getById(task.projectId);
    const facts = project ? await repositories.projects.getFacts(task.projectId) : [];

    let result;
    try {
      result = await aiService.suggestDayCloseUpdate({
        taskTitle: task.title,
        recentUpdates: updates.map((u) => ({ choice: u.choice, note: u.note })),
        projectFacts: facts.map((f) => f.fact),
      });
    } catch (error) {
      return aiFailureResponse(error);
    }

    return NextResponse.json(result);
  });
}
