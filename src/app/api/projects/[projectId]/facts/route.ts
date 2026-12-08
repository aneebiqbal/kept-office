import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { runInTransaction } from "@/infrastructure/db/transaction";
import { sql } from "drizzle-orm";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { projectId } = await params;

      if (!can(authUser.person, "project:edit")) {
        return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
      }

      const body = await request.json();
      const fact = String(body.fact ?? "").trim();
      const factType = String(body.factType ?? "context").trim() || "context";
      if (!fact) {
        return NextResponse.json({ error: "Fact is required" }, { status: 400 });
      }

      const { repositories } = container;

      return await runInTransaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.current_org_id', ${orgId}, true)`);
        const project = await repositories.projects.getById(projectId, tx);
        if (!project || project.orgId !== orgId) {
          return NextResponse.json({ error: "Project not found" }, { status: 404 });
        }

        const saved = await repositories.projects.addFact({
          orgId,
          projectId,
          factType,
          fact,
          source: "manual",
          addedBy: authUser.person.id,
        }, tx);

        return NextResponse.json({ fact: saved }, { status: 201 });
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to add fact" },
        { status: 500 },
      );
    }
  });
}
