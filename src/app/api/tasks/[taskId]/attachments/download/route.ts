import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { canSeeProject, seesAllOrgProjects } from "@/application/project-visibility";

export async function GET(request: Request, { params }: { params: Promise<{ taskId: string }> }) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { taskId } = await params;
      const { searchParams } = new URL(request.url);
      const attachmentId = searchParams.get("id");
      if (!attachmentId) return NextResponse.json({ error: "Missing attachment id" }, { status: 400 });

      const { repositories } = container;

      const attachment = await repositories.taskAttachments.getById(attachmentId);
      if (!attachment || attachment.taskId !== taskId || attachment.orgId !== orgId) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }

      const task = await repositories.tasks.getById(taskId);
      if (!task) return NextResponse.json({ error: "Not found" }, { status: 404 });

      const project = await repositories.projects.getById(task.projectId);
      if (!project || project.orgId !== orgId) return NextResponse.json({ error: "Not found" }, { status: 404 });

      // Admin/Owner can always download
      if (!seesAllOrgProjects(authUser.person)) {
        const hasAccess = await canSeeProject(repositories, authUser.person, project);
        if (!hasAccess) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      const storageUrl = process.env.NEON_STORAGE_URL;
      if (!storageUrl) return NextResponse.json({ error: "Storage not configured — set NEON_STORAGE_URL in your deployment environment" }, { status: 503 });

      // Proxy download from Neon Storage (bucket may be private)
      const fileRes = await fetch(`${storageUrl.replace(/\/$/, "")}/${attachment.storageKey}`);
      if (!fileRes.ok) return NextResponse.json({ error: "File not found" }, { status: 404 });

      return new NextResponse(fileRes.body, {
        status: 200,
        headers: {
          "Content-Type": attachment.fileType || "application/octet-stream",
          "Content-Disposition": `attachment; filename="${encodeURIComponent(attachment.fileName)}"`,
          "Content-Length": String(attachment.fileSize || 0),
        },
      });
    } catch {
      return NextResponse.json({ error: "Failed to download" }, { status: 500 });
    }
  });
}
