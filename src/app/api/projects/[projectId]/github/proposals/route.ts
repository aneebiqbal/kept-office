import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { ProjectKnowledgeService } from "@/application/knowledge/project-knowledge-service";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { projectId } = await params;
  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    const project = await container.repositories.projects.getById(projectId);
    if (!project || project.orgId !== orgId) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    const service = new ProjectKnowledgeService(container.repositories, container.aiExecutor);
    const proposals = await service.listProposals(projectId, "pending");
    return NextResponse.json({ proposals });
  });
}
