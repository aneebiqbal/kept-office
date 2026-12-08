import Link from "next/link";
import { withAuthedRepos } from "@/lib/auth/repos";
import { ArrowLeft } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { PageContainer } from "@/components/ui/page-container";
import { Tabs } from "@/components/ui/tabs";
import { ProjectToolbar } from "@/components/project/project-toolbar";
import { can } from "@/application/authorization";
import { canSeeProject } from "@/application/project-visibility";
import type { ReactNode } from "react";

export const dynamic = "force-dynamic";

export default async function ProjectCockpitLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ projectId: string }>;
}) {
  const { projectId } = await params;

  return await withAuthedRepos(async (authed) => {
    const { repositories, authUser } = authed;

    const project = await repositories.projects.getById(projectId);
    if (!project) return null;

    if (!canSeeProject(repositories, authUser.person, project)) {
      return null;
    }

    const client = project.clientId ? await repositories.clients.getById(project.clientId) : null;
    const assignments = await repositories.projectAssignments.getByProject(projectId);
    const teamPeople = await repositories.people.getByIds([
      ...new Set(assignments.map((a) => a.personId)),
    ]);
    const team = assignments.map((a) => ({
      role: a.role,
      person: teamPeople.get(a.personId) ?? null,
    }));
    const owner = team.find((t) => t.role === "owner")?.person ?? null;
    const people = (await repositories.people.getByOrgId(project.orgId)).filter((p) => p.active);
    const projects = await repositories.projects.getByOrgId(project.orgId);
    const canManage = can(authUser.person, "project:edit");

    const base = `/projects/${projectId}`;
    const tabs = [
      { label: "Overview", href: base },
      { label: "Work", href: `${base}/work` },
      { label: "Client", href: `${base}/client` },
      { label: "Knowledge", href: `${base}/knowledge` },
      { label: "Activity", href: `${base}/activity` },
    ];

    return (
      <PageContainer>
        <Link
          href="/projects"
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-text"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to projects
        </Link>

        <div className="mb-8 flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-text md:text-3xl">{project.name}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-[15px] text-text-muted">
              <span>{client?.name ?? "Unknown client"}</span>
              {owner && (
                <div className="inline-flex items-center gap-2">
                  <Avatar name={owner.name} size="sm" />
                  {owner.name}
                </div>
              )}
            </div>
          </div>
          <ProjectToolbar
            projectId={project.id}
            projectName={project.name}
            status={project.status}
            canManage={canManage}
            people={people.map((p) => ({ id: p.id, name: p.name, role: p.role }))}
            projects={projects.map((p) => ({ id: p.id, name: p.name, slug: p.slug }))}
          />
        </div>

        <div className="mb-8">
          <Tabs items={tabs} />
        </div>

        {children}
      </PageContainer>
    );
  });
}
