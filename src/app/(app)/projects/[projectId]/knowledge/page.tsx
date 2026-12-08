import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageContainer } from "@/components/ui/page-container";
import { can } from "@/application/authorization";
import { KnowledgeActions } from "@/components/project/knowledge-actions";
import { GitHubConnectionCard } from "@/components/project/github-connection-card";
import {
  KNOWLEDGE_TOPIC_LABELS,
  normalizeKnowledgeTopic,
  type KnowledgeTopic,
} from "@/domain/knowledge/knowledge";

/**
 * Everything the ZIP import taught us about this project.
 * Context only — nothing here becomes work unless a human says so.
 */
export default async function ProjectKnowledgePage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  const orgId = authUser.organization.id;
  const canManage = can(authUser.person, "project:edit");
  const canImport = can(authUser.person, "import:manage");

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;

    const project = await repositories.projects.getById(projectId);
    if (!project || project.orgId !== orgId) notFound();

    const knowledge = await repositories.knowledge.getByProject(projectId);
    const facts = await repositories.projects.getFacts(projectId);

    const byTopic = new Map<KnowledgeTopic, typeof knowledge>();
    for (const entry of knowledge) {
      const topic = normalizeKnowledgeTopic(entry.topic);
      const list = byTopic.get(topic) ?? [];
      list.push(entry);
      byTopic.set(topic, list);
    }
    const topics = Array.from(byTopic.entries()).sort((a, b) => a[0].localeCompare(b[0]));

    return (
      <PageContainer>
        <div className="mb-6">
          <h2 className="text-lg font-semibold text-text">Knowledge</h2>
          <p className="text-[13px] text-text-muted">
            Everything Kept knows about this project. Context only — it never becomes work on its own.
          </p>
        </div>

        <KnowledgeActions projectId={projectId} canManage={canManage} canImport={canImport} />
        {canManage && <GitHubConnectionCard projectId={projectId} />}

        <div className="space-y-8">
          {facts.length > 0 && (
            <section>
              <p className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">Project facts</p>
              <Card className="divide-y divide-border-subtle p-0">
                {facts.map((fact) => (
                  <div key={fact.id} className="px-5 py-3.5">
                    <p className="text-[14px] text-text">{fact.fact}</p>
                    <p className="mt-1 text-[11.5px] text-text-faint">
                      {fact.factType} · {fact.source ?? "unknown source"}
                    </p>
                  </div>
                ))}
              </Card>
            </section>
          )}

          {topics.length === 0 && facts.length === 0 ? (
            <Card className="p-8">
              <p className="text-[15px] font-medium text-text">No knowledge yet</p>
              <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
                Add a fact, add a knowledge entry, or upload a project ZIP — everything Kept learns lands here.
              </p>
            </Card>
          ) : (
            topics.map(([topic, entries]) => (
              <section key={topic}>
                <div className="mb-3 flex items-center gap-2">
                  <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">
                    {KNOWLEDGE_TOPIC_LABELS[topic]}
                  </p>
                  <Badge tone="neutral">{entries.length}</Badge>
                </div>
                <div className="space-y-3">
                  {entries.map((entry) => (
                    <Card key={entry.id}>
                      <CardHeader className="flex items-center justify-between">
                        <span className="truncate">{entry.sourceFile ?? KNOWLEDGE_TOPIC_LABELS[topic]}</span>
                      </CardHeader>
                      <CardContent>
                        <pre className="whitespace-pre-wrap break-words font-sans text-[13.5px] leading-relaxed text-text-secondary">
                          {entry.content.length > 1200
                            ? `${entry.content.slice(0, 1200)}\n…`
                            : entry.content}
                        </pre>
                        <p className="mt-2 text-[11.5px] text-text-faint">
                          {entry.importId ? "Imported from ZIP" : "Manually added"}
                          {entry.sourceFile ? ` · ${entry.sourceFile}` : ""}
                          {" · "}{entry.createdAt.toLocaleDateString()}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </section>
            ))
          )}
        </div>
      </PageContainer>
    );
  });
}
