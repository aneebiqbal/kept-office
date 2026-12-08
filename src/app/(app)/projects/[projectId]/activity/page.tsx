import { withAuthedRepos } from "@/lib/auth/repos";
import { formatDate, formatTime } from "@/lib/dates";
import { formatEventType } from "@/lib/events/format-event";
import { EmptyState } from "@/components/ui/empty-state";
import { Card } from "@/components/ui/card";
import { History, GitPullRequest, MessageSquare, AlertCircle, CheckCircle2, Clock } from "lucide-react";
import type { ActivityEvent, ActivityEventType } from "@/domain/events/event";

const DEFAULT_TIMEZONE = "Asia/Karachi";

const EVENT_ICONS: Partial<Record<ActivityEventType, typeof History>> = {
  GITHUB_PR_OPENED: GitPullRequest,
  GITHUB_PR_MERGED: GitPullRequest,
  GITHUB_COMMITS_PUSHED: GitPullRequest,
  CLIENT_MESSAGE_RECEIVED: MessageSquare,
  CLIENT_REPLY_SENT: MessageSquare,
  REPLY_DRAFTED: MessageSquare,
  BLOCKER_REPORTED: AlertCircle,
  BLOCKER_RESOLVED: CheckCircle2,
  RESPONSIBILITY_COMPLETED: CheckCircle2,
  COMMITMENT_CREATED: Clock,
  COMMITMENT_MET: CheckCircle2,
};

function groupByDay(events: ActivityEvent[], tz: string) {
  const groups = new Map<string, ActivityEvent[]>();
  for (const event of events) {
    const key = formatDate(event.occurredAt, tz);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(event);
  }
  return Array.from(groups.entries());
}

export default async function ProjectActivityPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  try {
    return await withAuthedRepos(async (authed) => {
      const { repositories } = authed;

      const project = await repositories.projects.getById(projectId);
      if (!project) return null;

      const org = await repositories.organizations.getById(project.orgId);
      const tz = org?.timezone ?? DEFAULT_TIMEZONE;

      const events = await repositories.events.getByProject(projectId, 50);

      if (events.length === 0) {
        return (
          <EmptyState
            icon={History}
            title="No activity yet"
            description="Checkpoints, messages, and GitHub events will show up here as they happen."
          />
        );
      }

      const grouped = groupByDay(events, tz);

      return (
        <div className="space-y-8">
          {grouped.map(([day, dayEvents]) => (
            <div key={day}>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-text-faint">{day}</p>
              <div className="space-y-4 border-l border-border pl-4">
                {dayEvents.map((event) => {
                  const Icon = EVENT_ICONS[event.eventType] ?? History;
                  return (
                    <div key={event.id} className="relative flex items-start gap-3">
                      <div className="absolute -left-[21px] mt-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-surface-muted">
                        <Icon className="h-2.5 w-2.5 text-text-faint" />
                      </div>
                      <div>
                        <p className="text-sm text-text">{formatEventType(event.eventType)}</p>
                        <p className="text-xs text-text-faint">{formatTime(event.occurredAt, tz)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      );
    });
  } catch (error) {
    console.error("[ActivityPage] Error:", error instanceof Error ? error.message : String(error));
    return (
      <Card className="p-8 text-center">
        <p className="text-sm font-medium text-text">Unable to load project activity</p>
        <p className="mt-1 text-xs text-text-muted">
          {error instanceof Error ? error.message : "An unexpected error occurred"}
        </p>
      </Card>
    );
  }
}
