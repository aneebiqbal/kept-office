import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { clients, projectImports, projects } from "@/infrastructure/db/schema";
import { eq, sql } from "drizzle-orm";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { withOrgContext } from "@/infrastructure/db/session";
import { createProjectFromImport } from "@/lib/safe-import/create-project";
import { attachImportToExistingProject } from "@/lib/safe-import/attach-knowledge";
import { runInTransaction } from "@/infrastructure/db/transaction";
import { generateId } from "@/lib/utils";
import { can } from "@/application/authorization";

export async function POST(request: Request, ctx: { params: Promise<{ importId: string }> }) {
  const form = await request.formData();
  const field = (key: string) => {
    const value = form.get(key);
    return typeof value === "string" ? value : "";
  };
  const body = {
    action: field("action"),
    clientId: field("clientId"),
    clientName: field("clientName"),
    name: field("name"),
    slug: field("slug"),
  };
  const result = await reviewImport(ctx.params, body);
  if (result instanceof NextResponse && result.headers.get("content-type")?.includes("application/json")) {
    const data = await result.clone().json() as { projectId?: string; status?: string; error?: string };
    if (data.projectId) {
      return NextResponse.redirect(new URL(`/projects/${data.projectId}`, request.url), 303);
    }
    if (data.status === "rejected") {
      return NextResponse.redirect(new URL("/imports", request.url), 303);
    }
    if (data.error) {
      return NextResponse.redirect(new URL(`/imports/${(await ctx.params).importId}?error=${encodeURIComponent(data.error)}`, request.url), 303);
    }
  }
  return result;
}

export async function PATCH(request: Request, { params }: { params: Promise<{ importId: string }> }) {
  const body = await request.json();
  return reviewImport(params, body);
}

async function reviewImport(
  params: Promise<{ importId: string }>,
  body: {
    action: string;
    clientId?: string;
    clientName?: string;
    name?: string;
    slug?: string;
    reviewComment?: string;
  },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;

  return withOrgContext(orgId, async () => {
    try {
      const { importId } = await params;

      if (!can(authUser.person, "import:manage")) {
        return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
      }

      const { action, name, slug } = body;

      if (action !== "approve" && action !== "reject") {
        return NextResponse.json({ error: "Invalid action" }, { status: 400 });
      }

      return await runInTransaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.current_org_id', ${orgId}, true)`);

        // Lock the row so two concurrent approvals cannot both pass the
        // ready_for_review check and apply the import twice.
        const rows = await tx.select().from(projectImports).where(eq(projectImports.id, importId)).limit(1).for("update");
        const imp = rows[0];

        if (!imp) {
          return NextResponse.json({ error: "Import not found" }, { status: 404 });
        }

        if (imp.status !== "ready_for_review") {
          return NextResponse.json({ error: `Cannot ${action} import in status: ${imp.status}` }, { status: 400 });
        }

        if (action === "reject") {
          await tx.update(projectImports)
            .set({
              status: "rejected",
              reviewComment: body.reviewComment || null,
              reviewReviewedAt: new Date(),
              reviewReviewedBy: authUser.person.id,
              updatedAt: new Date(),
            })
            .where(eq(projectImports.id, importId));

          return NextResponse.json({ success: true, status: "rejected" });
        }

        const data = imp.extractedData ?? {};
        const knowledgeEntries = (data.knowledgeEntries && data.knowledgeEntries.length > 0)
          ? data.knowledgeEntries
          : imp.extractedText
            ? [{ topic: imp.originalFilename, content: imp.extractedText.slice(0, 8000), source: imp.originalFilename }]
            : [];

        // Mode 2: attach the approved knowledge to an existing project. The
        // project, client and company are never created or modified.
        if (imp.targetProjectId) {
          const projectRows = await tx.select().from(projects).where(eq(projects.id, imp.targetProjectId)).limit(1);
          const project = projectRows[0];
          if (!project || project.orgId !== orgId) {
            return NextResponse.json({ error: "Target project not found" }, { status: 404 });
          }

          await attachImportToExistingProject({
            importId,
            orgId: imp.orgId,
            projectId: project.id,
            ownerId: authUser.person.id,
            facts: data.facts || [],
            knowledgeEntries,
            overview: data.overview ?? null,
            tx,
          });

          await tx.update(projectImports)
            .set({
              status: "approved",
              resultingProjectId: project.id,
              reviewReviewedAt: new Date(),
              reviewReviewedBy: authUser.person.id,
              updatedAt: new Date(),
            })
            .where(eq(projectImports.id, importId));

          return NextResponse.json({ success: true, status: "approved", projectId: project.id });
        }

        // Mode 1: create a new project (existing behaviour).
        if (!name || !slug) {
          return NextResponse.json({ error: "Project name and slug are required" }, { status: 400 });
        }

        let clientId = body.clientId || "";
        if (clientId) {
          const clientRows = await tx.select().from(clients).where(eq(clients.id, clientId)).limit(1);
          const client = clientRows[0];
          if (!client || client.orgId !== orgId) {
            return NextResponse.json({ error: "Invalid client" }, { status: 400 });
          }
        } else {
          clientId = generateId();
          await tx.insert(clients).values({
            id: clientId,
            orgId,
            name: (body.clientName || name).trim() || "Imported client",
            contactName: "Unknown",
          });
        }

        const projectId = await createProjectFromImport({
          importId,
          orgId: imp.orgId,
          clientId,
          ownerId: authUser.person.id,
          name,
          slug,
          description: data.clientContext?.description || null,
          facts: data.facts || [],
          knowledgeEntries,
          overview: data.overview ?? null,
          tx,
        });

        await tx.update(projectImports)
          .set({
            status: "approved",
            clientId,
            resultingProjectId: projectId,
            reviewReviewedAt: new Date(),
            reviewReviewedBy: authUser.person.id,
            updatedAt: new Date(),
          })
          .where(eq(projectImports.id, importId));

        return NextResponse.json({ success: true, status: "approved", projectId });
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Review failed" },
        { status: 500 },
      );
    }
  });
}
