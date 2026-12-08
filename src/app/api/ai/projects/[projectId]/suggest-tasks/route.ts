import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { canSeeProject, seesAllOrgProjects } from "@/application/project-visibility";
import { aiFailureResponse } from "@/lib/ai/ai-errors";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!can(authUser.person, "ai:use")) {
    return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    const { repositories, aiService } = container;

    const body = await request.json();
    const { projectId } = body;

    const project = await repositories.projects.getById(projectId);
    if (!project || project.orgId !== orgId) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    if (!seesAllOrgProjects(authUser.person)) {
      const hasAccess = await canSeeProject(repositories, {
        id: authUser.person.id,
        role: authUser.person.role,
        orgId,
      }, project);
      if (!hasAccess) {
        return NextResponse.json({ error: "Project not found" }, { status: 404 });
      }
    }

    const tasks = await repositories.tasks.getByProjectId(projectId);
    const knowledge = await repositories.knowledge.getByProject(projectId);
    const recentMessages = await repositories.messages.getRecentByProject(projectId, 5);

    let result;
    try {
      result = await aiService.suggestTasks({
        projectId,
        projectName: project.name,
        source: "client_message",
        activeTasks: tasks.map((t) => ({ id: t.id, title: t.title, status: "active" })),
        knowledge: knowledge.map((k) => ({ topic: k.topic, content: k.content })),
        recentClientMessages: recentMessages.map((m) => m.text),
      });
    } catch (error) {
      return aiFailureResponse(error);
    }

    return NextResponse.json(result);
  });
}
