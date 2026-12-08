import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import Link from "next/link";
import { cookies } from "next/headers";
import { withOrgContext } from "@/infrastructure/db/session";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { getAuthDb } from "@/infrastructure/db";
import { projectImports, clients, projects } from "@/infrastructure/db/schema";
import { and, eq } from "drizzle-orm";
import { seesAllOrgProjects } from "@/application/project-visibility";
import { ArrowLeft } from "lucide-react";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardHeader, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function ImportReviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ importId: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { importId } = await params;
  const query = await searchParams;
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) notFound();

  if (!seesAllOrgProjects(authUser.person)) {
    return null;
  }

  const orgId = authUser.organization.id;

  return withOrgContext(orgId, async () => {
    const db = getAuthDb();

    const impRows = await db.select().from(projectImports).where(and(
      eq(projectImports.id, importId),
      eq(projectImports.orgId, orgId),
    )).limit(1);
    const imp = impRows[0];
    if (!imp) notFound();

    const clientRows = await db.select().from(clients).where(eq(clients.orgId, orgId));
    const targetProject = imp.targetProjectId
      ? (await db.select().from(projects).where(and(
        eq(projects.id, imp.targetProjectId),
        eq(projects.orgId, orgId),
      )).limit(1))[0] ?? null
      : null;
    const data = imp.extractedData;
    const files = imp.fileManifest ?? [];
    const extractedFiles = files.filter((file) => file.extracted);
    const defaultName = imp.originalFilename.replace(/\.(zip|md|txt|markdown)$/i, "");
    const defaultSlug = defaultName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

    return (
      <PageContainer>
        <Link href="/imports" className="mb-4 inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-text">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to imports
        </Link>

        <PageHeader
          title={imp.originalFilename}
          description={`${imp.status.replaceAll("_", " ")} · ${extractedFiles.length} of ${files.length || 0} files read · ${Math.round(imp.fileSizeBytes / 1024)} KB`}
        />

        {query.error && (
          <Card className="mb-6 border-danger">
            <CardContent className="text-sm text-danger">{query.error}</CardContent>
          </Card>
        )}

        {imp.status === "failed" && (
          <Card className="mb-6 border-danger">
            <CardContent className="text-sm text-danger">{imp.errorMessage}</CardContent>
          </Card>
        )}

        <div className="mb-8 grid gap-6 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
          <Card>
            <CardHeader>Source files</CardHeader>
            <CardContent className="space-y-2">
              {files.length === 0 ? (
                <p className="text-sm text-text-muted">No files were listed from this upload.</p>
              ) : (
                files.map((file) => (
                  <div key={file.path} className="flex items-center justify-between gap-3 rounded-lg bg-surface-muted px-3 py-2 text-sm">
                    <span className="truncate font-medium text-text">{file.path}</span>
                    <span className={file.extracted ? "text-success" : "text-text-faint"}>
                      {file.extracted ? "Read" : "Skipped"}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>Extracted text</CardHeader>
            <CardContent>
              {imp.extractedText ? (
                <pre className="max-h-80 overflow-auto whitespace-pre-wrap text-sm leading-relaxed text-text-secondary">
                  {imp.extractedText.slice(0, 6000)}
                  {imp.extractedText.length > 6000 ? "\n…" : ""}
                </pre>
              ) : (
                <p className="text-sm text-text-muted">
                  No document text was recovered. Re-upload a ZIP that contains .md, .txt, .docx, or .pdf files.
                </p>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="mb-6 rounded-xl border border-primary/20 bg-primary-subtle/40 px-5 py-4">
          <p className="text-[14px] font-semibold text-primary">Imports create knowledge, not work</p>
          <p className="mt-1 text-[13px] leading-relaxed text-text-muted">
            {targetProject
              ? `Approving adds the knowledge below to “${targetProject.name}”. The project itself is not changed, and no tasks, blockers, or commitments are created.`
              : "Approving this import creates a context-rich project with zero tasks, blockers, or commitments. Work mentioned below is a suggestion for you to review — nothing is assigned until you say so."}
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <ExtractCard title={`Knowledge (${data?.knowledgeEntries?.length ?? 0})`} empty="No source sections extracted.">
            {data?.knowledgeEntries?.map((item, i) => (
              <div key={i} className="rounded-lg bg-surface-muted p-3">
                <p className="font-medium">{item.topic}</p>
                {item.source && <p className="mt-0.5 text-xs text-text-faint">{item.source}</p>}
                <p className="mt-2 line-clamp-5 text-sm text-text-secondary">{item.content}</p>
              </div>
            ))}
          </ExtractCard>

          <ExtractCard title={`Facts (${data?.facts?.length ?? 0})`} empty="No facts yet.">
            {data?.facts?.map((item, i) => (
              <div key={i} className="rounded-lg bg-surface-muted p-3">
                <p>{item.fact}</p>
                <span className="text-xs text-text-faint">{item.type} · {item.confidence}%</span>
              </div>
            ))}
          </ExtractCard>

          <ExtractCard title={`Work mentioned in handover (${data?.suggestedWork?.length ?? 0}) — suggestions only`} empty="No pending work mentioned.">
            {data?.suggestedWork?.map((item, i) => (
              <div key={i} className="rounded-lg bg-surface-muted p-3">
                <p className="font-medium">{item.title}</p>
                <p className="mt-1 text-xs text-text-faint">{item.reason}</p>
              </div>
            ))}
            {(data?.suggestedWork?.length ?? 0) > 0 && (
              <p className="text-[12px] text-text-faint">
                {targetProject
                  ? "Use Add Task on the project page to turn any of these into real work."
                  : "After creating the project, use Add Task on the project page to turn any of these into real work."}
              </p>
            )}
          </ExtractCard>
        </div>

        {imp.status === "ready_for_review" && (
          <div className="mt-8">
            <Card>
              <CardHeader>{targetProject ? "Add knowledge to this project" : "Create project from these documents"}</CardHeader>
              <CardContent>
                {targetProject ? (
                  <div className="space-y-4">
                    <p className="text-sm leading-relaxed text-text-muted">
                      Importing into <span className="font-medium text-text">{targetProject.name}</span>.
                      The project, client and company are not changed. Facts and knowledge already on the
                      project are skipped.
                    </p>
                    <form action={`/api/imports/${importId}`} method="POST">
                      <input type="hidden" name="action" value="approve" />
                      <button type="submit" className="rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground">
                        Approve and add knowledge
                      </button>
                    </form>
                    <form action={`/api/imports/${importId}`} method="POST">
                      <input type="hidden" name="action" value="reject" />
                      <button type="submit" className="rounded-lg bg-danger px-4 py-2.5 text-sm font-medium text-white">
                        Reject
                      </button>
                    </form>
                  </div>
                ) : (
                  <>
                    <form action={`/api/imports/${importId}`} method="POST" className="space-y-4">
                      <input type="hidden" name="action" value="approve" />
                      <div className="grid gap-4 md:grid-cols-2">
                        <div>
                          <label htmlFor="import-name" className="mb-1 block text-sm font-medium">Project name</label>
                          <input
                            id="import-name"
                            name="name"
                            type="text"
                            required
                            className="h-11 w-full rounded-lg border border-border bg-surface px-3.5 text-[15px]"
                            defaultValue={defaultName}
                          />
                        </div>
                        <div>
                          <label htmlFor="import-slug" className="mb-1 block text-sm font-medium">Slug</label>
                          <input
                            id="import-slug"
                            name="slug"
                            type="text"
                            required
                            pattern="[a-z0-9-]+"
                            className="h-11 w-full rounded-lg border border-border bg-surface px-3.5 text-[15px]"
                            defaultValue={defaultSlug}
                          />
                        </div>
                        <div>
                          <label htmlFor="import-client" className="mb-1 block text-sm font-medium">Existing client</label>
                          <select id="import-client" name="clientId" className="h-11 w-full rounded-lg border border-border bg-surface px-3.5 text-[15px]">
                            <option value="">Create a new client</option>
                            {clientRows.map((client) => (
                              <option key={client.id} value={client.id}>{client.name}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="import-clientname" className="mb-1 block text-sm font-medium">New client name</label>
                          <input
                            id="import-clientname"
                            name="clientName"
                            type="text"
                            className="h-11 w-full rounded-lg border border-border bg-surface px-3.5 text-[15px]"
                            placeholder={defaultName}
                          />
                        </div>
                      </div>
                      <button type="submit" className="rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground">
                        Approve and create project
                      </button>
                    </form>
                    <form action={`/api/imports/${importId}`} method="POST" className="mt-3">
                      <input type="hidden" name="action" value="reject" />
                      <button type="submit" className="rounded-lg bg-danger px-4 py-2.5 text-sm font-medium text-white">
                        Reject
                      </button>
                    </form>
                  </>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </PageContainer>
    );
  });
}

function ExtractCard({
  title,
  empty,
  children,
}: {
  title: string;
  empty: string;
  children: ReactNode;
}) {
  const items = Array.isArray(children) ? children.filter(Boolean) : children;
  const hasItems = Array.isArray(items) ? items.length > 0 : Boolean(items);

  return (
    <Card>
      <CardHeader>{title}</CardHeader>
      <CardContent className="space-y-2 text-sm">
        {hasItems ? children : <p className="text-text-muted">{empty}</p>}
      </CardContent>
    </Card>
  );
}
