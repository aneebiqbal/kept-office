import type { Repositories } from "@/application/services";
import { listVisibleProjects, type Viewer } from "@/application/project-visibility";
import { formatRelative } from "@/lib/dates";

export interface InboxItem {
  id: string;
  project: string;
  projectId: string;
  category: "reply_needed" | "commitment_confirm" | "blocker_input" | "responsibility_update";
  reason: string;
  age: string;
  cta: string;
  ctaHref: string;
  sortDate: Date;
}

/**
 * Build the Inbox item list for a person.
 *
 * This is the single source of truth for both the Inbox page and the sidebar
 * badge. It only contains items where someone is waiting on the person:
 * unanswered client messages, open blockers, and overdue commitments.
 */
export async function buildInboxItems(
  repositories: Repositories,
  person: Viewer,
  orgId: string,
  timezone: string,
): Promise<InboxItem[]> {
  const projects = await listVisibleProjects(repositories, person, orgId);
  if (projects.length === 0) return [];

  // Batch the per-project lookups: three queries total instead of three per project.
  const projectIds = projects.map((p) => p.id);
  const [messagesByProject, blockersByProject, commitmentsByProject] = await Promise.all([
    repositories.messages.getByProjectIds(projectIds),
    repositories.blockers.getOpenByProjectIds(projectIds),
    repositories.commitments.getOpenByProjectIds(projectIds),
  ]);

  const items: InboxItem[] = [];

  for (const project of projects) {
    const messages = messagesByProject.get(project.id) ?? [];
    const inboundMessages = messages.filter((m) => m.direction === "inbound");
    const outboundMessages = messages.filter((m) => m.direction === "outbound");

    for (const msg of inboundMessages) {
      const hasResponse = outboundMessages.some((o) => o.occurredAt > msg.occurredAt);
      if (!hasResponse) {
        items.push({
          id: `reply-${msg.id}`,
          project: project.name,
          projectId: project.id,
          category: "reply_needed",
          reason: `Client message requires response: "${msg.text.slice(0, 80)}..."`,
          age: formatRelative(msg.occurredAt, timezone),
          cta: "View message",
          ctaHref: `/projects/${project.id}/client`,
          sortDate: msg.occurredAt,
        });
      }
    }

    const blockers = blockersByProject.get(project.id) ?? [];
    for (const blocker of blockers) {
      items.push({
        id: `blocker-${blocker.id}`,
        project: project.name,
        projectId: project.id,
        category: "blocker_input",
        reason: `Active blocker needs resolution: "${blocker.description}"`,
        age: formatRelative(blocker.openedAt, timezone),
        cta: "View project",
        ctaHref: `/projects/${project.id}`,
        sortDate: blocker.openedAt,
      });
    }

    const commitments = commitmentsByProject.get(project.id) ?? [];
    for (const commitment of commitments) {
      if (commitment.dueAt && commitment.dueAt < new Date()) {
        items.push({
          id: `commitment-${commitment.id}`,
          project: project.name,
          projectId: project.id,
          category: "commitment_confirm",
          reason: `Overdue commitment: "${commitment.text}"`,
          age: formatRelative(commitment.dueAt, timezone),
          cta: "Review commitment",
          ctaHref: `/projects/${project.id}`,
          sortDate: commitment.dueAt,
        });
      }
    }
  }

  items.sort((a, b) => b.sortDate.getTime() - a.sortDate.getTime());
  return items;
}
