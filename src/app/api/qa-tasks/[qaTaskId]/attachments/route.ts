import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { seesAllOrgProjects } from "@/application/project-visibility";

async function canAccessQATask(
  repositories: {
    qaTasks: { getById(id: string): Promise<{ id: string; orgId: string; assignedTo: string; createdBy: string } | null> };
    teams: { getByOrgId(orgId: string): Promise<Array<{ id: string; leadId: string | null }>> };
    teamMembers: { getByTeamId(teamId: string): Promise<Array<{ personId: string }>> };
  },
  authUser: { person: { id: string; role: string } },
  qaTaskId: string,
): Promise<boolean> {
  const qaTask = await repositories.qaTasks.getById(qaTaskId);
  if (!qaTask) return false;

  if (seesAllOrgProjects(authUser.person)) return true;
  if (qaTask.assignedTo === authUser.person.id) return true;
  if (qaTask.createdBy === authUser.person.id) return true;

  if (authUser.person.role === "team_lead") {
    const teams = await repositories.teams.getByOrgId(qaTask.orgId);
    const ledTeams = teams.filter((t) => t.leadId === authUser.person.id);
    const memberIds = new Set<string>();
    for (const team of ledTeams) {
      const members = await repositories.teamMembers.getByTeamId(team.id);
      members.forEach((m) => memberIds.add(m.personId));
    }
    if (memberIds.has(qaTask.assignedTo) || memberIds.has(qaTask.createdBy)) return true;
  }

  return false;
}

export async function GET(_request: Request, { params }: { params: Promise<{ qaTaskId: string }> }) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { qaTaskId } = await params;
      const { repositories } = container;

      const qaTask = await repositories.qaTasks.getById(qaTaskId);
      if (!qaTask || qaTask.orgId !== orgId) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }

      const hasAccess = await canAccessQATask(repositories, authUser, qaTaskId);
      if (!hasAccess) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }

      const attachments = await repositories.qaTaskAttachments.getByQATaskId(qaTaskId);
      return NextResponse.json({ attachments });
    } catch {
      return NextResponse.json({ error: "Failed to fetch attachments" }, { status: 500 });
    }
  });
}

export async function POST(request: Request, { params }: { params: Promise<{ qaTaskId: string }> }) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { qaTaskId } = await params;
      const { repositories } = container;

      const qaTask = await repositories.qaTasks.getById(qaTaskId);
      if (!qaTask || qaTask.orgId !== orgId) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }

      const isAssignee = qaTask.assignedTo === authUser.person.id;
      const isCreator = qaTask.createdBy === authUser.person.id;
      const isManager = seesAllOrgProjects(authUser.person);
      if (!isAssignee && !isCreator && !isManager) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      const description = formData.get("description") as string | null;

      if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

      const storageKey = `qa-attachments/${qaTaskId}/${Date.now()}-${file.name}`;

      // Write file bytes to Neon Storage
      const storageUrl = process.env.NEON_STORAGE_URL;
      if (storageUrl) {
        const fileBuffer = Buffer.from(await file.arrayBuffer());
        await fetch(`${storageUrl.replace(/\/$/, "")}/${storageKey}`, {
          method: "PUT",
          body: fileBuffer,
        });
      }

      const attachment = await repositories.qaTaskAttachments.create({
        orgId,
        qaTaskId,
        uploadedBy: authUser.person.id,
        fileName: file.name,
        fileSize: file.size,
        fileType: file.type || "application/octet-stream",
        storageKey,
        description,
      });

      return NextResponse.json({ attachment }, { status: 201 });
    } catch {
      return NextResponse.json({ error: "Failed to upload" }, { status: 500 });
    }
  });
}
