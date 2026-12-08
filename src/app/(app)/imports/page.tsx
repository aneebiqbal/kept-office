import Link from "next/link";
import { cookies } from "next/headers";
import { ArrowLeft, Upload } from "lucide-react";
import { PageContainer, SectionHeading } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { getAuthDb } from "@/infrastructure/db";
import { projectImports, clients } from "@/infrastructure/db/schema";
import { eq } from "drizzle-orm";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { withOrgContext } from "@/infrastructure/db/session";
import { can } from "@/application/authorization";

export const dynamic = "force-dynamic";

export default async function ImportsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const query = await searchParams;
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return null;

  if (!can(authUser.person, "import:manage")) {
    return null;
  }

  const orgId = authUser.organization.id;

  return withOrgContext(orgId, async () => {
    const db = getAuthDb();
    const [imports, clientRows] = await Promise.all([
      db.select().from(projectImports).where(eq(projectImports.orgId, orgId)),
      db.select().from(clients).where(eq(clients.orgId, orgId)),
    ]);

    return (
      <PageContainer>
        <Link href="/projects" className="mb-4 inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-text">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to projects
        </Link>

        <PageHeader
          title="Import a project"
          description="Upload the original ZIP. We unzip it, read every .md, .txt, .docx, and .pdf, then turn that source into a project you can review."
        />

        {query.error && (
          <Card className="mb-6 border-danger">
            <CardContent className="text-sm text-danger">{query.error}</CardContent>
          </Card>
        )}

        <div className="grid gap-8 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <Card>
            <CardContent>
              <form action="/api/imports" method="POST" encType="multipart/form-data" className="space-y-5">
                <div>
                  <label className="mb-2 block text-sm font-medium text-text">ZIP or markdown file</label>
                  <input
                    name="file"
                    type="file"
                    accept=".zip,.md,.txt,.markdown"
                    required
                    className="w-full text-sm"
                  />
                </div>
                <div>
                  <label className="mb-2 block text-sm font-medium text-text">Client (optional)</label>
                  <select name="clientId" className="h-11 w-full rounded-lg border border-border bg-surface px-3.5 text-[15px]">
                    <option value="">Select client...</option>
                    {clientRows.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground">
                  <Upload className="h-4 w-4" />
                  Upload and process
                </button>
              </form>
            </CardContent>
          </Card>

          <div>
            <SectionHeading title="Recent imports" />
            {imports.length === 0 ? (
              <EmptyState icon={Upload} title="No imports yet" description="Upload a ZIP file to get started." />
            ) : (
              <div className="space-y-3">
                {imports.map((imp) => (
                  <Link key={imp.id} href={`/imports/${imp.id}`} className="block">
                    <Card interactive className="flex items-center justify-between p-5">
                      <div className="min-w-0">
                        <p className="truncate text-[15px] font-medium">{imp.originalFilename}</p>
                        <p className="mt-1 text-sm text-text-muted">{new Date(imp.createdAt).toLocaleDateString()}</p>
                      </div>
                      <span className={`ml-4 flex-shrink-0 text-xs font-medium ${
                        imp.status === "ready_for_review" ? "text-info" :
                        imp.status === "approved" ? "text-success" :
                        imp.status === "failed" ? "text-danger" :
                        "text-text-muted"
                      }`}>
                        {imp.status.replaceAll("_", " ")}
                      </span>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </PageContainer>
    );
  });
}
