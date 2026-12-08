import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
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
      const { repositories } = container;

      const task = await repositories.tasks.getById(taskId);
      if (!task || task.orgId !== orgId) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      if (!seesAllOrgProjects(authUser.person)) {
        const project = await repositories.projects.getById(task.projectId);
        const hasAccess = project
          ? await canSeeProject(repositories, {
              id: authUser.person.id,
              role: authUser.person.role,
              orgId,
            }, project)
          : false;
        if (!hasAccess) {
          return NextResponse.json({ error: "Not found" }, { status: 404 });
        }
      }

      const attachments = await repositories.taskAttachments.getByTaskId(taskId);
      return NextResponse.json({ attachments });
    } catch {
      return NextResponse.json({ error: "Failed to fetch attachments" }, { status: 500 });
    }
  });
}

export async function POST(request: Request, { params }: { params: Promise<{ taskId: string }> }) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { taskId } = await params;
      const { repositories } = container;

      const task = await repositories.tasks.getById(taskId);
      if (!task || task.orgId !== orgId) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }
      if (!seesAllOrgProjects(authUser.person)) {
        const project = await repositories.projects.getById(task.projectId);
        const hasAccess = project
          ? await canSeeProject(repositories, {
              id: authUser.person.id,
              role: authUser.person.role,
              orgId,
            }, project)
          : false;
        if (!hasAccess) {
          return NextResponse.json({ error: "Not found" }, { status: 404 });
        }
      }

      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      const description = formData.get("description") as string | null;

      if (!file) return NextResponse.json({ error: "No file provided" }, { status: 400 });

      const storageKey = `task-attachments/${taskId}/${Date.now()}-${file.name}`;

      // Write file bytes to Neon Storage
      const storageUrl = process.env.NEON_STORAGE_URL;
      if (storageUrl) {
        const fileBuffer = Buffer.from(await file.arrayBuffer());
        await fetch(`${storageUrl.replace(/\/$/, "")}/${storageKey}`, {
          method: "PUT",
          body: fileBuffer,
        });
      }

      const attachment = await repositories.taskAttachments.create({
        orgId: authUser.organization.id,
        taskId,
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

export async function DELETE(request: Request, { params }: { params: Promise<{ taskId: string }> }) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { taskId } = await params;
      const { repositories } = container;

      const { searchParams } = new URL(request.url);
      const attachmentId = searchParams.get("id");
      if (!attachmentId) return NextResponse.json({ error: "Missing attachment id" }, { status: 400 });

      const attachment = await repositories.taskAttachments.getById(attachmentId);
      if (!attachment || attachment.taskId !== taskId) {
        return NextResponse.json({ error: "Not found" }, { status: 404 });
      }

      const isOwner = attachment.uploadedBy === authUser.person.id;
      const canManage = can(authUser.person, "task:edit_any");
      if (!isOwner && !canManage) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      await repositories.taskAttachments.delete(attachmentId);
      return NextResponse.json({ success: true });
    } catch {
      return NextResponse.json({ error: "Failed to delete" }, { status: 500 });
    }
  });
}
