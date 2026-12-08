import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { canSeeProject, listVisibleProjects, seesAllOrgProjects } from "@/application/project-visibility";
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

    const people = await repositories.people.getByOrgId(orgId);
    const activePeople = people.filter((p) => p.active);

    let projects;
    if (projectId) {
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
      projects = [project];
    } else {
      projects = await listVisibleProjects(repositories, authUser.person, orgId);
    }

    const activeProjects = [];
    for (const proj of projects) {
      const tasks = await repositories.tasks.getByProjectId(proj.id);
      const commitments = await repositories.commitments.getOpenByProject(proj.id);
      const blockers = await repositories.blockers.getOpenByProject(proj.id);
      const knowledge = await repositories.knowledge.getByProject(proj.id);

      const activeTasks: string[] = [];
      for (const task of tasks) {
        const state = await repositories.tasks.getState(task.id);
        const status = state?.status ?? "active";
        if (status === "active" || status === "blocked") {
          activeTasks.push(task.title);
        }
      }

      activeProjects.push({
        name: proj.name,
        activeTasks,
        openCommitments: commitments.map((c) => c.text),
        blockers: blockers.map((b) => b.description),
        knowledge: knowledge.map((k) => `${k.topic}: ${k.content}`),
      });
    }

    let result;
    try {
      result = await aiService.generateWeeklyPlan({
        projectName: projectId ? projects[0]?.name ?? "All Projects" : "All Projects",
        activeProjects,
        people: activePeople.map((p) => ({ id: p.id, name: p.name, role: p.role })),
        lastWeekUnfinished: [],
      });
    } catch (error) {
      return aiFailureResponse(error);
    }

    return NextResponse.json(result);
  });
}
