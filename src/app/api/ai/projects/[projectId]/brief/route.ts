import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { canSeeProject, seesAllOrgProjects } from "@/application/project-visibility";
import { aiFailureResponse } from "@/lib/ai/ai-errors";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await params;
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

    const facts = await repositories.projects.getFacts(projectId);
    const tasks = await repositories.tasks.getByProjectId(projectId);
    const commitments = await repositories.commitments.getOpenByProject(projectId);
    const blockers = await repositories.blockers.getOpenByProject(projectId);
    const events = await repositories.events.getByProject(projectId, 10);
    const knowledge = await repositories.knowledge.getByProject(projectId);
    const assignments = await repositories.projectAssignments.getByProject(projectId);

    const team = await Promise.all(
      assignments.map(async (a) => {
        const person = await repositories.people.getById(a.personId);
        return { name: person?.name ?? "Unknown", role: a.role };
      }),
    );

    const activeTasks: string[] = [];
    for (const task of tasks) {
      const state = await repositories.tasks.getState(task.id);
      const status = state?.status ?? "active";
      if (status === "active" || status === "blocked") {
        activeTasks.push(task.title);
      }
    }

    let result;
    try {
      result = await aiService.generateProjectBrief({
        projectName: project.name,
        projectFacts: facts.map((f) => f.fact),
        activeTasks,
        openCommitments: commitments.map((c) => c.text),
        blockers: blockers.map((b) => b.description),
        team,
        recentActivity: events.map((e) => `${e.eventType}: ${JSON.stringify(e.payload)}`),
        knowledge: knowledge.map((k) => `${k.topic}: ${k.content}`),
      });
    } catch (error) {
      return aiFailureResponse(error);
    }

    return NextResponse.json(result);
  });
}
