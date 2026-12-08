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
    const { projectId, activeTasks, knowledge, recentClientMessages } = body;

    const project = projectId ? await repositories.projects.getById(projectId) : null;
    if (projectId && (!project || project.orgId !== orgId)) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    if (project && !seesAllOrgProjects(authUser.person)) {
      const hasAccess = await canSeeProject(repositories, {
        id: authUser.person.id,
        role: authUser.person.role,
        orgId,
      }, project);
      if (!hasAccess) {
        return NextResponse.json({ error: "Project not found" }, { status: 404 });
      }
    }
    const projectName = project?.name ?? "All Projects";

    let tasks = activeTasks ?? [];
    let knowledgeItems = knowledge ?? [];
    let messages = recentClientMessages ?? [];

    if (project && !activeTasks) {
      const projectTasks = await repositories.tasks.getByProjectId(projectId);
      for (const task of projectTasks) {
        const state = await repositories.tasks.getState(task.id);
        const status = state?.status ?? "active";
        if (status === "active" || status === "blocked") {
          tasks.push({ id: task.id, title: task.title, status });
        }
      }
    }

    if (project && !knowledge) {
      const kb = await repositories.knowledge.getByProject(projectId);
      knowledgeItems = kb.map((k) => ({ topic: k.topic, content: k.content }));
    }

    let result;
    try {
      result = await aiService.suggestTasks({
        projectId: projectId ?? "",
        projectName,
        source: "weekly_plan",
        activeTasks: tasks,
        knowledge: knowledgeItems,
        recentClientMessages: messages,
      });
    } catch (error) {
      return aiFailureResponse(error);
    }

    try {
      await repositories.events.createAiRun({
        orgId,
        projectId: projectId ?? null,
        runType: "task-suggest",
        promptVersion: "task-suggest-v1",
        model: "organisation-routing",
        contextSources: [`tasks:${tasks.length}`, `knowledge:${knowledgeItems.length}`],
        output: JSON.stringify(result.suggestions),
      });
    } catch {
      // Continue even if logging fails
    }

    return NextResponse.json(result);
  });
}
