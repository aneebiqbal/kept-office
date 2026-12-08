import type { Project } from "@/domain/projects/project";
import type { Repositories } from "@/application/services";

export type Viewer = { id: string; role: string; orgId?: string | null };

export function seesAllOrgProjects(person: Viewer): boolean {
  return person.role === "owner" || person.role === "ceo" || person.role === "admin" || person.role === "manager";
}

async function teamLeadProjectIds(
  repos: Pick<Repositories, "projects" | "projectAssignments" | "tasks" | "teams" | "teamMembers">,
  person: Viewer,
  orgId: string,
): Promise<Set<string>> {
  const ids = new Set<string>();

  // Projects assigned to the team lead personally
  const leadAssignments = await repos.projectAssignments.getByPerson(person.id);
  leadAssignments.forEach((a) => ids.add(a.projectId));

  const leadTasks = await repos.tasks.getByAssignee(person.id);
  leadTasks.forEach((t) => ids.add(t.projectId));

  // Find teams where this person is the lead
  const allTeams = await repos.teams.getByOrgId(orgId);
  const ledTeams = allTeams.filter((t) => t.leadId === person.id);

  for (const team of ledTeams) {
    const members = await repos.teamMembers.getByTeamId(team.id);
    for (const member of members) {
      const memberAssignments = await repos.projectAssignments.getByPerson(member.personId);
      memberAssignments.forEach((a) => ids.add(a.projectId));
      const memberTasks = await repos.tasks.getByAssignee(member.personId);
      memberTasks.forEach((t) => ids.add(t.projectId));
    }
  }

  return ids;
}

export async function listVisibleProjects(
  repos: Pick<Repositories, "projects" | "projectAssignments" | "tasks" | "teams" | "teamMembers" | "qaTasks">,
  person: Viewer,
  orgId: string,
): Promise<Project[]> {
  const all = await repos.projects.getByOrgId(orgId);
  if (seesAllOrgProjects(person)) return all;

  if (person.role === "team_lead") {
    const visibleIds = await teamLeadProjectIds(repos, person, orgId);
    return all.filter((p) => p.primaryOwnerId === person.id || visibleIds.has(p.id));
  }

  const [assignments, assignedTasks, qaTasks] = await Promise.all([
    repos.projectAssignments.getByPerson(person.id),
    repos.tasks.getByAssignee(person.id),
    repos.qaTasks.getByAssignee(person.id),
  ]);
  const visibleIds = new Set<string>([
    ...assignments.map((a: { projectId: string }) => a.projectId),
    ...assignedTasks.map((t: { projectId: string }) => t.projectId),
    ...qaTasks.map((q: { projectId: string }) => q.projectId),
  ]);

  return all.filter((project) => project.primaryOwnerId === person.id || visibleIds.has(project.id));
}

export async function canSeeProject(
  repos: Pick<Repositories, "projectAssignments" | "tasks" | "projects" | "teams" | "teamMembers" | "qaTasks">,
  person: Viewer,
  project: Project,
): Promise<boolean> {
  if (person.orgId && project.orgId !== person.orgId) return false;
  if (seesAllOrgProjects(person)) return true;
  if (project.primaryOwnerId === person.id) return true;

  if (person.role === "team_lead" && person.orgId) {
    const ids = await teamLeadProjectIds(repos, person, person.orgId);
    if (ids.has(project.id)) return true;
  }

  const [assignments, tasks, qaTasks] = await Promise.all([
    repos.projectAssignments.getByProject(project.id),
    repos.tasks.getByProjectId(project.id),
    repos.qaTasks.getByAssignee(person.id),
  ]);
  return (
    assignments.some((a) => a.personId === person.id)
    || tasks.some((t) => t.assignedTo === person.id)
    || qaTasks.some((q) => q.projectId === project.id)
  );
}
