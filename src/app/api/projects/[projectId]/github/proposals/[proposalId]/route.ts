import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { ProjectKnowledgeService } from "@/application/knowledge/project-knowledge-service";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string; proposalId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(authUser.person, "project:edit")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { projectId, proposalId } = await params;
  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    const project = await container.repositories.projects.getById(projectId);
    if (!project || project.orgId !== orgId) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as { action?: string };
    const service = new ProjectKnowledgeService(container.repositories, container.aiExecutor);

    if (body.action === "approve") {
      await service.applyProposal(proposalId, authUser.person.id);
      return NextResponse.json({ ok: true });
    }
    if (body.action === "reject") {
      await service.rejectProposal(proposalId, authUser.person.id);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "action must be approve or reject" }, { status: 400 });
  });
}


