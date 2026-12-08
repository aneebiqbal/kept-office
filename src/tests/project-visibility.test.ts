import { describe, it, expect } from "vitest";
import { MockProjectRepository } from "@/infrastructure/repositories/mock/project";
import { MockProjectAssignmentRepository } from "@/infrastructure/repositories/mock/project-assignment";
import { MockTaskRepository } from "@/infrastructure/repositories/mock/task";
import { MockQATaskRepository } from "@/infrastructure/repositories/mock/qa-task";
import { MockTeamRepository, MockTeamMemberRepository } from "@/infrastructure/repositories/mock/team";
import { canSeeProject, listVisibleProjects, seesAllOrgProjects } from "@/application/project-visibility";
import { SEED_ORG_ID, SEED_PERSON_HASSAN, SEED_PERSON_ANEEB, SEED_PERSON_ANAS, SEED_PERSON_MAZAR, SEED_PROJECT_RELAY } from "@/mocks/seeds/seed-ids";

describe("project visibility", () => {
  it("lets admins see every org project", () => {
    expect(seesAllOrgProjects({ id: SEED_PERSON_ANEEB, role: "owner" })).toBe(true);
    expect(seesAllOrgProjects({ id: SEED_PERSON_HASSAN, role: "developer" })).toBe(false);
  });

  it("shows a developer only assigned or owned projects", async () => {
    const repos = {
      projects: new MockProjectRepository(),
      projectAssignments: new MockProjectAssignmentRepository(),
      tasks: new MockTaskRepository(),
      qaTasks: new MockQATaskRepository(),
      teams: new MockTeamRepository(),
      teamMembers: new MockTeamMemberRepository(),
    };

    const hassan = await listVisibleProjects(
      repos,
      { id: SEED_PERSON_HASSAN, role: "developer" },
      SEED_ORG_ID,
    );
    expect(hassan.map((p) => p.id)).toContain(SEED_PROJECT_RELAY);

    const anas = await listVisibleProjects(
      repos,
      { id: SEED_PERSON_ANAS, role: "developer" },
      SEED_ORG_ID,
    );
    expect(anas).toHaveLength(0);
  });

  it("lets a QA assignee see a project through a QA assignment", async () => {
    const repos = {
      projects: new MockProjectRepository(),
      projectAssignments: new MockProjectAssignmentRepository(),
      tasks: new MockTaskRepository(),
      qaTasks: new MockQATaskRepository(),
      teams: new MockTeamRepository(),
      teamMembers: new MockTeamMemberRepository(),
    };

    const project = await repos.projects.getById(SEED_PROJECT_RELAY);
    expect(project).not.toBeNull();

    // Mazar is QA for a Relay task but is not a Relay project member or task assignee.
    const qaAssignee = { id: SEED_PERSON_MAZAR, role: "qa", orgId: SEED_ORG_ID };
    await expect(canSeeProject(repos, qaAssignee, project!)).resolves.toBe(true);

    // A QA user with no QA assignment on the project still cannot see it.
    const unrelatedQa = { id: "a0000000-0000-0000-0000-000000000099", role: "qa", orgId: SEED_ORG_ID };
    await expect(canSeeProject(repos, unrelatedQa, project!)).resolves.toBe(false);
  });
});
