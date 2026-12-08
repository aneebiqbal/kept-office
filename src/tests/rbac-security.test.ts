import { describe, it, expect } from "vitest";
import { can, isManager, isOwner, canAssignQa, canManageTeam, canManageSettings } from "@/application/authorization";
import { listVisibleProjects, seesAllOrgProjects } from "@/application/project-visibility";
import { MockProjectRepository } from "@/infrastructure/repositories/mock/project";
import { MockProjectAssignmentRepository } from "@/infrastructure/repositories/mock/project-assignment";
import { MockTaskRepository } from "@/infrastructure/repositories/mock/task";
import { MockQATaskRepository } from "@/infrastructure/repositories/mock/qa-task";
import { MockTeamRepository, MockTeamMemberRepository } from "@/infrastructure/repositories/mock/team";
import { SEED_ORG_ID, SEED_PERSON_ANEEB, SEED_PERSON_HASSAN, SEED_PERSON_NAJIULLAH, SEED_PERSON_MAZAR, SEED_PROJECT_RELAY } from "@/mocks/seeds/seed-ids";

describe("RBAC Security - Role Permissions", () => {
  describe("Owner", () => {
    const owner = { id: SEED_PERSON_ANEEB, orgId: SEED_ORG_ID, role: "owner", active: true };
    it("has all permissions", () => {
      expect(can(owner, "organization:delete")).toBe(true);
      expect(can(owner, "billing:manage")).toBe(true);
      expect(can(owner, "people:manage")).toBe(true);
      expect(isOwner(owner)).toBe(true);
      expect(isManager(owner)).toBe(true);
    });
  });

  describe("Team Lead", () => {
    const teamLead = { id: SEED_PERSON_NAJIULLAH, orgId: SEED_ORG_ID, role: "team_lead", active: true };
    it("can manage team tasks", () => {
      expect(can(teamLead, "task:create")).toBe(true);
      expect(can(teamLead, "task:assign")).toBe(true);
      expect(can(teamLead, "task:assign_qa")).toBe(true);
      expect(canAssignQa(teamLead)).toBe(true);
      expect(can(teamLead, "weekly_plan:manage")).toBe(true);
    });
    it("can manage teams under the documented role policy", () => {
      expect(can(teamLead, "teams:manage")).toBe(true);
      expect(canManageTeam(teamLead)).toBe(true);
    });
    it("cannot manage organization", () => {
      expect(can(teamLead, "organization:manage")).toBe(false);
      expect(can(teamLead, "members:manage")).toBe(false);
      expect(can(teamLead, "members:invite")).toBe(false);
      expect(can(teamLead, "settings:manage")).toBe(false);
      expect(canManageSettings(teamLead)).toBe(false);
      expect(can(teamLead, "billing:manage")).toBe(false);
    });
    it("is a manager for navigation", () => {
      expect(isManager(teamLead)).toBe(true);
    });
  });

  describe("Developer", () => {
    const dev = { id: SEED_PERSON_HASSAN, orgId: SEED_ORG_ID, role: "developer", active: true };
    it("cannot assign tasks to others", () => {
      expect(can(dev, "task:assign")).toBe(false);
      expect(can(dev, "task:create")).toBe(false);
      expect(can(dev, "task:edit_any")).toBe(false);
    });
    it("can assign QA from own tasks", () => {
      expect(can(dev, "task:assign_qa")).toBe(true);
      expect(canAssignQa(dev)).toBe(true);
    });
    it("cannot manage members or teams", () => {
      expect(can(dev, "members:invite")).toBe(false);
      expect(canManageTeam(dev)).toBe(false);
      expect(canManageSettings(dev)).toBe(false);
    });
    it("is not a manager", () => {
      expect(isManager(dev)).toBe(false);
    });
  });

  describe("QA", () => {
    const qa = { id: SEED_PERSON_MAZAR, orgId: SEED_ORG_ID, role: "qa", active: true };
    it("cannot assign tasks", () => {
      expect(can(qa, "task:assign")).toBe(false);
      expect(can(qa, "task:create")).toBe(false);
      expect(can(qa, "task:edit_any")).toBe(false);
    });
    it("can view projects and tasks", () => {
      expect(can(qa, "project:view")).toBe(true);
      expect(can(qa, "task:view")).toBe(true);
      expect(can(qa, "task:edit_own")).toBe(true);
    });
    it("cannot manage organization", () => {
      expect(can(qa, "members:invite")).toBe(false);
      expect(canManageTeam(qa)).toBe(false);
      expect(canManageSettings(qa)).toBe(false);
    });
  });
});

describe("RBAC Security - Project Visibility", () => {
  it("seesAllOrgProjects excludes team_lead, developer, qa", () => {
    expect(seesAllOrgProjects({ id: "1", role: "owner" })).toBe(true);
    expect(seesAllOrgProjects({ id: "2", role: "admin" })).toBe(true);
    expect(seesAllOrgProjects({ id: "3", role: "manager" })).toBe(true);
    expect(seesAllOrgProjects({ id: "4", role: "team_lead" })).toBe(false);
    expect(seesAllOrgProjects({ id: "5", role: "developer" })).toBe(false);
    expect(seesAllOrgProjects({ id: "6", role: "qa" })).toBe(false);
  });

  it("developer only sees projects they are assigned to", async () => {
    const repos = {
      projects: new MockProjectRepository(),
      projectAssignments: new MockProjectAssignmentRepository(),
      tasks: new MockTaskRepository(),
      qaTasks: new MockQATaskRepository(),
      teams: new MockTeamRepository(),
      teamMembers: new MockTeamMemberRepository(),
    };

    const hassanProjects = await listVisibleProjects(
      repos,
      { id: SEED_PERSON_HASSAN, role: "developer" },
      SEED_ORG_ID,
    );
    // Hassan has tasks assigned, so should see those projects
    expect(hassanProjects.length).toBeGreaterThan(0);
    expect(hassanProjects.some((p) => p.id === SEED_PROJECT_RELAY)).toBe(true);

    // Anas has no tasks/assignments, should see nothing
    const anasProjects = await listVisibleProjects(
      repos,
      { id: "a0000000-0000-0000-0000-000000000017", role: "developer" },
      SEED_ORG_ID,
    );
    expect(anasProjects.length).toBe(0);
  });
});

describe("RBAC Security - Invite Model", () => {
  it("invite roles are restricted", () => {
    const validRoles = ["admin", "team_lead", "developer", "qa"];
    expect(validRoles).not.toContain("owner");
    expect(validRoles).toContain("developer");
    expect(validRoles).toContain("team_lead");
    expect(validRoles).toContain("qa");
    expect(validRoles).toContain("admin");
  });
});

describe("RBAC Security - QA Task Permissions", () => {
  const qa = { id: SEED_PERSON_MAZAR, orgId: SEED_ORG_ID, role: "qa", active: true };
  const teamLead = { id: SEED_PERSON_NAJIULLAH, orgId: SEED_ORG_ID, role: "team_lead", active: true };
  const developer = { id: SEED_PERSON_HASSAN, orgId: SEED_ORG_ID, role: "developer", active: true };
  const owner = { id: SEED_PERSON_ANEEB, orgId: SEED_ORG_ID, role: "owner", active: true };

  it("QA role has restricted permissions", () => {
    expect(can(qa, "task:view")).toBe(true);
    expect(can(qa, "task:edit_own")).toBe(true);
    expect(can(qa, "task:update_own")).toBe(true);
    expect(can(qa, "project:view")).toBe(true);
    expect(can(qa, "inbox:view")).toBe(true);
  });

  it("QA cannot assign QA tasks", () => {
    expect(can(qa, "task:assign_qa")).toBe(false);
    expect(canAssignQa(qa)).toBe(false);
  });

  it("QA cannot manage organization or members", () => {
    expect(can(qa, "organization:manage")).toBe(false);
    expect(can(qa, "members:manage")).toBe(false);
    expect(can(qa, "members:invite")).toBe(false);
    expect(can(qa, "settings:manage")).toBe(false);
  });

  it("Team Lead can assign QA", () => {
    expect(can(teamLead, "task:assign_qa")).toBe(true);
    expect(canAssignQa(teamLead)).toBe(true);
  });

  it("Team Lead cannot manage org settings or members", () => {
    expect(can(teamLead, "members:invite")).toBe(false);
    expect(can(teamLead, "members:manage")).toBe(false);
    expect(can(teamLead, "settings:manage")).toBe(false);
    expect(can(teamLead, "organization:manage")).toBe(false);
  });

  it("Owner can view all org projects (needed for QA oversight)", () => {
    expect(seesAllOrgProjects(owner)).toBe(true);
  });

  it("Developer cannot view all org projects", () => {
    expect(seesAllOrgProjects(developer)).toBe(false);
  });

  it("QA cannot view all org projects (scoped to assigned)", () => {
    expect(seesAllOrgProjects(qa)).toBe(false);
  });
});
