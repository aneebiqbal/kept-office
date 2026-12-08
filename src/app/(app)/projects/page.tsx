import Link from "next/link";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { AlertCircle, Clock, FolderKanban, Plus, Upload } from "lucide-react";
import { formatRelative } from "@/lib/dates";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { listVisibleProjects, seesAllOrgProjects } from "@/application/project-visibility";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  const orgId = authUser.organization.id;
  const rawCookie = sessionCookie ?? null;

  return withContainer(() => rawCookie, orgId, async (container) => {
    const { repositories } = container;

    const org = authUser.organization;
    const canCreateProject = can(authUser.person, "project:create");
    const canImport = can(authUser.person, "import:manage");

    const projects = await listVisibleProjects(repositories, authUser.person, orgId);
    const seesAll = seesAllOrgProjects(authUser.person);

    // Batch load all data to avoid N+1 queries
    const allProjectIds = projects.map((p) => p.id);
    const [tasksByProject, blockersByProject, commitmentsByProject, eventsByProject] =
      await Promise.all([
        repositories.tasks.getByProjectIds(allProjectIds),
        repositories.blockers.getOpenByProjectIds(allProjectIds),
        repositories.commitments.getOpenByProjectIds(allProjectIds),
        repositories.events.getByProjectIds(allProjectIds, 1),
      ]);

    // Batch load all task states
    const allTaskIds = [...tasksByProject.values()].flat().map((t) => t.id);
    const taskStatesMap = await repositories.tasks.getStatesByTaskIds(allTaskIds);

    // Batch load all clients and owners
    const clientIds = [...new Set(projects.map((p) => p.clientId))];
    const ownerIds = [...new Set(projects.map((p) => p.primaryOwnerId).filter((x): x is string => !!x))];
    const [clientsMap, peopleMap] = await Promise.all([
      repositories.clients.getByIds(clientIds),
      repositories.people.getByIds(ownerIds),
    ]);

    const projectData = projects.map((project) => {
      const tasks = tasksByProject.get(project.id) ?? [];
      const blockers = blockersByProject.get(project.id) ?? [];
      const commitments = commitmentsByProject.get(project.id) ?? [];
      const events = eventsByProject.get(project.id) ?? [];
      const activeCount = tasks.filter((t) => {
        const s = taskStatesMap.get(t.id);
        return s?.status === "active" || s?.status === "blocked";
      }).length;

      return {
        project,
        client: clientsMap.get(project.clientId),
        owner: project.primaryOwnerId ? peopleMap.get(project.primaryOwnerId) : null,
        openTaskCount: activeCount,
        blockerCount: blockers.length,
        commitmentCount: commitments.length,
        lastActivity: events[0] ?? null,
      };
    });

    return (
      <PageContainer>
        <PageHeader
          title="Projects"
          description={seesAll
            ? "Everything your team currently owns and delivers."
            : "Projects assigned to you."}
          action={
            canCreateProject || canImport ? (
              <>
                {canImport && (
                  <Link href="/imports">
                    <Button variant="secondary" icon={<Upload className="h-3.5 w-3.5" />}>Import ZIP</Button>
                  </Link>
                )}
                {canCreateProject && (
                  <Link href="/projects/new">
                    <Button icon={<Plus className="h-3.5 w-3.5" />}>New project</Button>
                  </Link>
                )}
              </>
            ) : undefined
          }
        />

        {projectData.length === 0 ? (
          <EmptyState
            icon={FolderKanban}
            title="No projects yet"
            description={canCreateProject
              ? "Create your first project and assign someone to own it."
              : "You will see a project here once work is assigned to you."}
            action={
              <Link href="/projects/new">
                <Button icon={<Plus className="h-3.5 w-3.5" />}>Create project</Button>
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {projectData.map(
              ({ project, client, owner, openTaskCount, blockerCount, commitmentCount, lastActivity }) => (
                <Link key={project.id} href={`/projects/${project.id}`} className="block h-full">
                  <Card interactive className="flex h-full flex-col p-6">
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <h2 className="truncate text-lg font-semibold text-text">{project.name}</h2>
                        <p className="mt-1 text-sm text-text-muted">{client?.name ?? "Unknown client"}</p>
                        {project.description && (
                          <p className="mt-3 line-clamp-2 text-[15px] leading-relaxed text-text-secondary">{project.description}</p>
                        )}
                      </div>
                      <StatusBadge status={project.status} />
                    </div>

                    <div className="mt-auto flex items-center gap-4 pt-6 text-sm">
                      {owner && (
                        <div className="flex items-center gap-2">
                          <Avatar name={owner.name} size="xs" />
                          <span className="text-text-muted">{owner.name}</span>
                        </div>
                      )}
                      <span className="text-text-secondary">
                        {openTaskCount} active
                      </span>
                      {blockerCount > 0 && (
                        <span className="flex items-center gap-1 text-warning">
                          <AlertCircle className="h-3.5 w-3.5" />
                          {blockerCount}
                        </span>
                      )}
                      {commitmentCount > 0 && (
                        <span className="flex items-center gap-1 text-text-muted">
                          <Clock className="h-3.5 w-3.5" />
                          {commitmentCount}
                        </span>
                      )}
                      {lastActivity && (
                        <span className="ml-auto text-text-faint">
                          {formatRelative(lastActivity.occurredAt, org?.timezone ?? "UTC")}
                        </span>
                      )}
                    </div>
                  </Card>
                </Link>
              ),
            )}
          </div>
        )}
      </PageContainer>
    );
  });
}
