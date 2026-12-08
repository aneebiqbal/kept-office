import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { runInTransaction } from "@/infrastructure/db/transaction";
import { projectImports, projects } from "@/infrastructure/db/schema";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await params;
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    if (!can(authUser.person, "project:edit")) {
      return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
    }

    const { repositories } = container;

    const project = await repositories.projects.getById(projectId);
    if (!project || project.orgId !== orgId) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const deleted = await runInTransaction(async (tx) => {
      await tx.execute(sql`SELECT set_config('app.current_org_id', ${orgId}, true)`);
      // An import targeting this project must not silently become a
      // new-project import. Refuse to delete while one is pending.
      const dependent = await tx.select({ id: projectImports.id }).from(projectImports)
        .where(eq(projectImports.targetProjectId, projectId))
        .limit(1);
      if (dependent.length > 0) {
        return { blocked: true as const };
      }
      await tx.delete(projects).where(eq(projects.id, projectId));
      return { blocked: false as const };
    });

    if (deleted.blocked) {
      return NextResponse.json(
        { error: "Project has pending imports and cannot be deleted" },
        { status: 409 },
      );
    }

    return NextResponse.json({ success: true });
  });
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const { projectId } = await params;
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!can(authUser.person, "project:edit")) {
    return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    const { repositories } = container;

    const project = await repositories.projects.getById(projectId);
    if (!project || project.orgId !== orgId) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const body = await request.json();
    const { status, primaryOwnerId } = body;

    if (status) {
      await repositories.projects.updateStatus(projectId, status);
    }

    if (primaryOwnerId) {
      await repositories.projects.updatePrimaryOwner(projectId, primaryOwnerId);
    }

    const updated = await repositories.projects.getById(projectId);
    return NextResponse.json({ project: updated });
  });
}
