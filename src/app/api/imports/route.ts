import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getDb } from "@/infrastructure/db";
import { runInTransaction } from "@/infrastructure/db/transaction";
import { clients, projectImports, projects } from "@/infrastructure/db/schema";
import { eq, sql } from "drizzle-orm";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { withContainer } from "@/config/container";
import { withOrgContext } from "@/infrastructure/db/session";
import { can } from "@/application/authorization";
import { generateId } from "@/lib/utils";
import { extractArchive } from "@/lib/safe-import/zip-text";
import { extractProjectUnderstanding } from "@/application/knowledge/extraction-engine";
import { redactSecrets } from "@/lib/safe-import/secret-redactor";

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [".zip", ".md", ".txt", ".markdown"];

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      if (!can(authUser.person, "import:manage")) {
        return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
      }

      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      const clientId = (formData.get("clientId") as string | null) || null;
      const projectId = (formData.get("projectId") as string | null) || null;

      if (!file) {
        return NextResponse.json({ error: "No file provided" }, { status: 400 });
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json({ error: "File too large (max 50MB)" }, { status: 400 });
      }

      const ext = file.name.substring(file.name.lastIndexOf(".")).toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        return NextResponse.json({ error: "Upload a .zip, .md, or .txt file" }, { status: 400 });
      }

      // Validate supplied references against the authenticated organisation.
      // RLS already scopes these reads; the explicit org check keeps the error
      // meaningful and defends against a future caller outside the RLS context.
      const db = getDb();
      if (clientId) {
        const clientRows = await db.select().from(clients).where(eq(clients.id, clientId)).limit(1);
        const client = clientRows[0];
        if (!client || client.orgId !== orgId) {
          return NextResponse.json({ error: "Invalid client" }, { status: 400 });
        }
      }

      let targetProjectId: string | null = null;
      if (projectId) {
        const projectRows = await db.select().from(projects).where(eq(projects.id, projectId)).limit(1);
        const project = projectRows[0];
        if (!project || project.orgId !== orgId) {
          return NextResponse.json({ error: "Invalid project" }, { status: 400 });
        }
        targetProjectId = project.id;
      }

      const importId = generateId();
      const storageKey = `imports/${orgId}/${importId}${ext}`;
      const buffer = Buffer.from(await file.arrayBuffer());

      const archive = extractArchive(file.name, buffer);
      const redactedText = redactSecrets(archive.text);
      if (!redactedText.trim()) {
        const message = "Could not read any documents in that file. Upload a ZIP of .md, .txt, .docx, or .pdf files.";
        if ((request.headers.get("accept") ?? "").includes("text/html")) {
          return NextResponse.redirect(new URL(`/imports?error=${encodeURIComponent(message)}`, request.url), 303);
        }
        return NextResponse.json({ error: message }, { status: 400 });
      }
      // ZIP and GitHub share the same extraction engine; the adapter only
      // prepares normalised files (path/content/type/source).
      const understanding = await extractProjectUnderstanding(
        archive.files
          .filter((item) => item.extracted)
          .map((item) => ({
            path: item.path,
            text: redactSecrets(item.text),
            type: item.type,
            size: item.size,
            sourceType: "zip" as const,
          })),
        orgId,
        container.aiExecutor,
        { sourceType: "zip" },
      );
      const extractedData = {
        facts: understanding.facts.map((fact) => ({
          fact: fact.fact,
          type: fact.type,
          confidence: fact.confidence,
          source: fact.source ?? null,
          sources: fact.sources ?? [],
        })),
        knowledgeEntries: understanding.knowledgeEntries.map((entry) => ({
          topic: entry.topic,
          content: entry.content,
          source: entry.source ?? null,
          sources: entry.sources ?? [],
        })),
        suggestedWork: understanding.suggestedWork,
        clientContext: {},
        overview: understanding.overview,
        modules: understanding.modules,
      };

      await runInTransaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.current_org_id', ${orgId}, true)`);
        await tx.insert(projectImports).values({
          id: importId,
          orgId,
          clientId,
          uploadedBy: authUser.person.id,
          storageKey,
          originalFilename: file.name,
          fileSizeBytes: file.size,
          status: "ready_for_review",
          targetProjectId,
          fileManifest: archive.files.map((item) => ({
            path: item.path,
            size: item.size,
            type: item.type,
            extracted: item.extracted,
          })),
          extractedText: redactedText.slice(0, 100000),
          redactedText: redactedText.slice(0, 100000),
          extractedData,
        });
      });

      const accept = request.headers.get("accept") ?? "";
      if (accept.includes("text/html")) {
        return NextResponse.redirect(new URL(`/imports/${importId}`, request.url), 303);
      }

      return NextResponse.json({ importId, status: "ready_for_review" }, { status: 201 });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Upload failed" },
        { status: 500 },
      );
    }
  });
}

export async function GET() {
  try {
    const cookieStore = await cookies();
    const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!can(authUser.person, "import:manage")) {
      return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
    }

    const orgId = authUser.organization.id;

    return await withOrgContext(orgId, async () => {
      const db = getDb();
      await db.execute(sql`SELECT set_config('app.current_org_id', ${orgId}, true)`);
      const rows = await db.select().from(projectImports).where(eq(projectImports.orgId, orgId));

      return NextResponse.json({ imports: rows });
    });
  } catch {
    return NextResponse.json({ error: "Failed to fetch imports" }, { status: 500 });
  }
}
