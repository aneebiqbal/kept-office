import { can } from "@/application/authorization";
import { withAuthedRepos } from "@/lib/auth/repos";
import { formatDateTime } from "@/lib/dates";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { MessageSquare } from "lucide-react";
import { ReplyComposer } from "@/components/project/reply-composer";
import { AddClientMessageForm } from "@/components/project/add-client-message-form";
import { ClientCommunicationProfile } from "@/components/project/client-communication-profile";

const DEFAULT_TIMEZONE = "Asia/Karachi";

export default async function ProjectClientPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  try {
    return await withAuthedRepos(async (authed) => {
      const { repositories, authUser } = authed;

      const project = await repositories.projects.getById(projectId);
      if (!project) return null;

      const org = await repositories.organizations.getById(project.orgId);
      const tz = org?.timezone ?? DEFAULT_TIMEZONE;

      const client = project.clientId ? await repositories.clients.getById(project.clientId) : null;
      const messages = await repositories.messages.getByProjectId(projectId);
      const facts = await repositories.projects.getFacts(projectId);
      const canManageClient = can(authUser.person, "client:manage");
      const canCreateTask = can(authUser.person, "task:create");
      const people = (await repositories.people.getByOrgId(project.orgId))
        .filter((p) => p.active)
        .map((p) => ({ id: p.id, name: p.name }));

      const sortedMessages = [...messages].sort(
        (a, b) => a.occurredAt.getTime() - b.occurredAt.getTime(),
      );

      return (
        <div className="space-y-6">
          {client && (
            <Card>
              <CardContent className="flex flex-wrap items-center gap-x-8 gap-y-2 text-sm">
                <div>
                  <span className="text-text-faint">Client</span>{" "}
                  <span className="font-medium text-text">{client.name}</span>
                </div>
                <div>
                  <span className="text-text-faint">Contact</span>{" "}
                  <span className="text-text">{client.contactName}</span>
                </div>
                <div>
                  <span className="text-text-faint">Technical level</span>{" "}
                  <span className="text-text capitalize">{client.technicalLevel}</span>
                </div>
              </CardContent>
            </Card>
          )}

          {client && (
            <ClientCommunicationProfile
              clientId={client.id}
              canManage={canManageClient}
              initial={{
                technicalLevel: client.technicalLevel,
                communicationTone: client.communicationTone,
                preferredDetail: client.preferredDetail,
                preferredLanguage: client.preferredLanguage,
                terminologyNotes: client.terminologyNotes ?? "",
                communicationNotes: client.communicationNotes ?? "",
              }}
            />
          )}

          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.5fr)_minmax(320px),1fr)]">
          <Card>
            <CardHeader>Conversation</CardHeader>
            <CardContent className="space-y-4">
              {sortedMessages.length === 0 ? (
                <EmptyState
                  icon={MessageSquare}
                  title="No messages yet"
                  description="Paste an email or Slack thread below. It stays on this project and can be used for AI replies."
                />
              ) : (
                sortedMessages.map((msg) => (
                  <div key={msg.id} className="border-b border-border pb-4 last:border-0 last:pb-0">
                    <div className="mb-1.5 flex items-center gap-2">
                      <Badge tone={msg.direction === "inbound" ? "neutral" : "info"}>
                        {msg.direction === "inbound" ? client?.name ?? "Client" : "You"}
                      </Badge>
                      <span className="text-xs text-text-faint">{msg.channel}</span>
                      <span className="ml-auto text-xs text-text-faint">
                        {formatDateTime(msg.occurredAt, tz)}
                      </span>
                    </div>
                    <p className="text-sm text-text">{msg.text}</p>
                    {msg.direction === "inbound" && (
                      <div className="mt-2">
                        <ReplyComposer
                          message={msg}
                          projectId={project.id}
                          projectName={project.name}
                          clientId={project.clientId}
                          clientName={client?.name ?? "Client"}
                          projectFacts={facts.map((f) => f.fact)}
                          people={people}
                          canCreateTask={canCreateTask}
                        />
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <AddClientMessageForm projectId={project.id} />
          </div>
        </div>
      );
    });
  } catch (error) {
    console.error("[ClientPage] Error:", error instanceof Error ? error.message : String(error));
    return (
      <Card className="p-8 text-center">
        <p className="text-sm font-medium text-text">Unable to load client conversation</p>
        <p className="mt-1 text-xs text-text-muted">
          {error instanceof Error ? error.message : "An unexpected error occurred"}
        </p>
      </Card>
    );
  }
}
