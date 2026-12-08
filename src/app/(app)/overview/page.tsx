import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { withContainer } from "@/config/container";
import { getWorkDate } from "@/lib/dates";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { isManager } from "@/application/authorization";
import { AdminOverview } from "./admin-overview";
import { PageContainer } from "@/components/ui/page-container";
import { TaskVisibilityService } from "@/application/task-visibility-service";
import { ExecutionSnapshotService } from "@/application/execution-snapshot-service";
import type { TaskExecutionSnapshot, ExecutionOverview, TeamExecutionSummary } from "@/domain/execution/execution-snapshot";
import type { AttentionItem } from "@/domain/execution/execution-state";

export default async function OverviewPage() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  if (!isManager(authUser.person)) {
    notFound();
  }

  const orgId = authUser.organization.id;

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;

    const timezone = authUser.organization.timezone;
    const workDate = getWorkDate(timezone);

    const visibility = new TaskVisibilityService(repositories);
    await visibility.activateDue(orgId, timezone);

    const [activePeople, allProjects, recentEvents] = await Promise.all([
      repositories.people.getByOrgId(orgId).then((all) => all.filter((p) => p.active)),
      repositories.projects.getByOrgId(orgId),
      repositories.events.getByOrg(orgId, 12),
    ]);

    let executionSnapshots: TaskExecutionSnapshot[] = [];
    let executionOverview: ExecutionOverview | null = null;
    let attentionItems: AttentionItem[] = [];
    let teamSummaries: TeamExecutionSummary[] = [];

    try {
      const executionService = new ExecutionSnapshotService(repositories);
      executionSnapshots = await executionService.getOrgExecutionSnapshots(orgId, timezone);
      executionOverview = executionService.buildOverview(executionSnapshots);
      attentionItems = executionService.buildAttentionItems(executionSnapshots, new Date(), workDate);

      const personMap = new Map(
        activePeople.map((p) => [p.id, { id: p.id, name: p.name, role: p.role }]),
      );
      teamSummaries = executionService.buildTeamSummaries(executionSnapshots, personMap);
    } catch (error) {
      console.error("Failed to load execution overview", error);
      executionSnapshots = [];
      executionOverview = null;
      attentionItems = [];
      teamSummaries = [];
    }

    const allCommitments = await repositories.commitments.getOpenByOrg(orgId);
    const ownerIds = [...new Set(allCommitments.map((c) => c.ownerId))];
    const ownersMap = await repositories.people.getByIds(ownerIds);
    const openCommitments = allCommitments.map((c) => ({
      id: c.id,
      text: c.text,
      dueAt: c.dueAt ? c.dueAt.toISOString() : null,
      projectName: allProjects.find((p) => p.id === c.projectId)?.name ?? "",
      ownerName: ownersMap.get(c.ownerId)?.name ?? "Unknown",
    }));

    return (
      <PageContainer>
        <AdminOverview
          workDate={workDate}
          projects={allProjects.filter((p) => p.status === "active").map((p) => ({ id: p.id, name: p.name }))}
          people={activePeople.map((p) => ({ id: p.id, name: p.name }))}
          recentEvents={recentEvents.map((e) => ({
            id: e.id,
            actorName: e.actorId ? (activePeople.find((p) => p.id === e.actorId)?.name ?? null) : null,
            eventType: e.eventType,
            payload: e.payload,
            occurredAt: e.occurredAt.toISOString(),
          }))}
          openCommitments={openCommitments}
          executionOverview={executionOverview}
          attentionItems={attentionItems}
          teamSummaries={teamSummaries}
          executionSnapshots={executionSnapshots}
        />
      </PageContainer>
    );
  });
}
