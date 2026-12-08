import type { Repositories } from "@/application/services";
import type { ProjectAssignment } from "@/domain/projects/project-assignment";
import { ok, err, type Result } from "@/lib/result";

export interface ProjectTeamInput {
  orgId: string;
  projectId: string;
  ownerId: string;
  contributorIds: string[];
  actorId: string;
}

export interface ProjectTeam {
  ownerId: string | null;
  contributors: string[];
  assignments: ProjectAssignment[];
}

/**
 * Project ownership is separate from tasks:
 * assigning a project gives access and visibility, it never creates workload.
 */
export class ProjectAssignmentService {
  private useTransactions: boolean;

  constructor(private repos: Repositories, options: { useTransactions?: boolean } = {}) {
    this.useTransactions = options.useTransactions ?? false;
  }

  async getProjectTeam(orgId: string, projectId: string): Promise<ProjectTeam> {
    const assignments = await this.repos.projectAssignments.getByProject(projectId);
    const inOrg = assignments.filter((a) => a.orgId === orgId);
    const ownerId = inOrg.find((a) => a.role === "owner")?.personId ?? null;
    const contributors = inOrg.filter((a) => a.role === "contributor").map((a) => a.personId);
    return { ownerId, contributors, assignments: inOrg };
  }

  async assignTeam(input: ProjectTeamInput): Promise<Result<ProjectTeam>> {
    const project = await this.repos.projects.getById(input.projectId);
    if (!project || project.orgId !== input.orgId) {
      return err("Project not found");
    }

    const changes: string[] = [];
    const previous = await this.getProjectTeam(input.orgId, input.projectId);
    const previousOwner = previous.ownerId;

    // Owner
    await this.repos.projectAssignments.upsert({
      orgId: input.orgId,
      projectId: input.projectId,
      personId: input.ownerId,
      role: "owner",
      assignedBy: input.actorId,
    });
    // Keep projects.primary_owner_id in sync for quick lookups
    await this.repos.projects.updatePrimaryOwner(input.projectId, input.ownerId);
    if (previousOwner !== input.ownerId) {
      changes.push(`owner:${input.ownerId}`);
    }

    // Contributors: add/update new ones
    for (const personId of input.contributorIds) {
      if (personId === input.ownerId) continue;
      await this.repos.projectAssignments.upsert({
        orgId: input.orgId,
        projectId: input.projectId,
        personId,
        role: "contributor",
        assignedBy: input.actorId,
      });
    }

    // Remove contributors no longer selected
    const keep = new Set([input.ownerId, ...input.contributorIds]);
    for (const assignment of previous.assignments) {
      if (!keep.has(assignment.personId)) {
        await this.repos.projectAssignments.remove(input.projectId, assignment.personId);
      }
    }

    await this.repos.events.create({
      orgId: input.orgId,
      projectId: input.projectId,
      taskId: null,
      actorId: input.actorId,
      eventType: "PROJECT_TEAM_ASSIGNED",
      payload: {
        ownerId: input.ownerId,
        contributors: input.contributorIds,
        changes,
      },
    });

    return ok(await this.getProjectTeam(input.orgId, input.projectId));
  }
}
