import { describe, it, expect } from "vitest";
import type { Person } from "@/domain/organization/organization";
import { can, isSameOrg, canAccessProject, canEditTask, isManager, isOwner, canManageTeam, canAssignQa, canManageSettings } from "@/application/authorization";

describe("authorization policies", () => {
  const ceo: Person = {
    id: "p1", orgId: "org1", authUserId: null, name: "CEO",
    email: "ceo@test.com", role: "ceo", avatarUrl: null,
    communicationProfile: {}, active: true, createdAt: new Date(), updatedAt: new Date(),
  };

  const admin: Person = {
    id: "p4", orgId: "org1", authUserId: null, name: "Admin",
    email: "admin@test.com", role: "admin", avatarUrl: null,
    communicationProfile: {}, active: true, createdAt: new Date(), updatedAt: new Date(),
  };

  const developer: Person = {
    id: "p2", orgId: "org1", authUserId: null, name: "Dev",
    email: "dev@test.com", role: "developer", avatarUrl: null,
    communicationProfile: {}, active: true, createdAt: new Date(), updatedAt: new Date(),
  };

  const bd: Person = {
    id: "p3", orgId: "org1", authUserId: null, name: "BD",
    email: "bd@test.com", role: "bd", avatarUrl: null,
    communicationProfile: {}, active: true, createdAt: new Date(), updatedAt: new Date(),
  };

  describe("Admin/CEO permissions", () => {
    it("can view all projects", () => {
      expect(can(ceo, "project:view")).toBe(true);
    });

    it("can create projects", () => {
      expect(can(ceo, "project:create")).toBe(true);
    });

    it("can manage people", () => {
      expect(can(ceo, "people:manage")).toBe(true);
    });

    it("can edit any task", () => {
      expect(can(ceo, "task:edit_any")).toBe(true);
      expect(can(admin, "task:edit_any")).toBe(true);
    });

    it("can create and assign tasks", () => {
      expect(can(ceo, "task:create")).toBe(true);
      expect(can(ceo, "task:assign")).toBe(true);
      expect(can(admin, "task:create")).toBe(true);
    });

    it("can manage weekly plans", () => {
      expect(can(ceo, "weekly_plan:manage")).toBe(true);
      expect(can(admin, "weekly_plan:manage")).toBe(true);
    });

    it("can assign project teams", () => {
      expect(can(ceo, "project:assign_team")).toBe(true);
      expect(can(admin, "project:assign_team")).toBe(true);
    });

    it("can manage imports", () => {
      expect(can(ceo, "import:manage")).toBe(true);
      expect(can(admin, "import:manage")).toBe(true);
    });

    it("is a manager", () => {
      expect(isManager(ceo)).toBe(true);
      expect(isManager(admin)).toBe(true);
    });
  });

  describe("Developer permissions", () => {
    it("can view projects", () => {
      expect(can(developer, "project:view")).toBe(true);
    });

    it("cannot create projects", () => {
      expect(can(developer, "project:create")).toBe(false);
    });

    it("cannot create or assign tasks", () => {
      expect(can(developer, "task:create")).toBe(false);
      expect(can(developer, "task:assign")).toBe(false);
    });

    it("cannot manage weekly plans", () => {
      expect(can(developer, "weekly_plan:manage")).toBe(false);
    });

    it("cannot cancel tasks", () => {
      expect(can(developer, "task:cancel")).toBe(false);
    });

    it("can update own tasks", () => {
      expect(can(developer, "task:update_own")).toBe(true);
    });

    it("can edit own tasks but not any", () => {
      expect(can(developer, "task:edit_own")).toBe(true);
      expect(can(developer, "task:edit_any")).toBe(false);
    });

    it("cannot manage people", () => {
      expect(can(developer, "people:manage")).toBe(false);
    });

    it("is not a manager", () => {
      expect(isManager(developer)).toBe(false);
    });
  });

  describe("BD permissions", () => {
    it("can view projects", () => {
      expect(can(bd, "project:view")).toBe(true);
    });

    it("can create projects", () => {
      expect(can(bd, "project:create")).toBe(true);
    });

    it("can manage clients", () => {
      expect(can(bd, "client:manage")).toBe(true);
    });

    it("cannot manage people", () => {
      expect(can(bd, "people:manage")).toBe(false);
    });

    it("cannot create tasks", () => {
      expect(can(bd, "task:create")).toBe(false);
    });
  });

  describe("organization isolation", () => {
    it("isSameOrg returns true for same org", () => {
      expect(isSameOrg(developer, "org1")).toBe(true);
    });

    it("isSameOrg returns false for different org", () => {
      expect(isSameOrg(developer, "org2")).toBe(false);
    });

    it("canAccessProject allows same-org access", () => {
      expect(canAccessProject(developer, "org1")).toBe(true);
    });

    it("canAccessProject denies cross-org access", () => {
      expect(canAccessProject(developer, "org2")).toBe(false);
    });
  });

  describe("task editing", () => {
    it("assignee can edit own task", () => {
      expect(canEditTask(developer, "p2")).toBe(true);
    });

    it("non-assignee cannot edit task without edit_any", () => {
      expect(canEditTask(developer, "p1")).toBe(false);
    });

    it("CEO can edit any task", () => {
      expect(canEditTask(ceo, "p2")).toBe(true);
    });
  });

  describe("Owner role", () => {
    const owner: Person = {
      id: "p5", orgId: "org1", authUserId: null, name: "Owner",
      email: "owner@test.com", role: "owner", avatarUrl: null,
      communicationProfile: {}, active: true, createdAt: new Date(), updatedAt: new Date(),
    };

    it("isOwner identifies owner", () => {
      expect(isOwner(owner)).toBe(true);
      expect(isOwner(ceo)).toBe(false);
    });

    it("owner has all permissions", () => {
      expect(can(owner, "organization:manage")).toBe(true);
      expect(can(owner, "organization:delete")).toBe(true);
      expect(can(owner, "billing:manage")).toBe(true);
      expect(can(owner, "members:invite")).toBe(true);
      expect(can(owner, "members:manage")).toBe(true);
      expect(can(owner, "teams:manage")).toBe(true);
      expect(can(owner, "task:create")).toBe(true);
      expect(can(owner, "task:assign")).toBe(true);
      expect(can(owner, "weekly_plan:manage")).toBe(true);
      expect(can(owner, "settings:manage")).toBe(true);
    });

    it("owner isManager", () => {
      expect(isManager(owner)).toBe(true);
    });
  });

  describe("Team Lead role", () => {
    const teamLead: Person = {
      id: "p6", orgId: "org1", authUserId: null, name: "TL",
      email: "tl@test.com", role: "team_lead", avatarUrl: null,
      communicationProfile: {}, active: true, createdAt: new Date(), updatedAt: new Date(),
    };

    it("team lead can manage team tasks", () => {
      expect(can(teamLead, "task:create")).toBe(true);
      expect(can(teamLead, "task:assign")).toBe(true);
      expect(can(teamLead, "task:assign_qa")).toBe(true);
      expect(can(teamLead, "task:edit_any")).toBe(true);
      expect(can(teamLead, "weekly_plan:manage")).toBe(true);
    });

    it("team lead can assign QA", () => {
      expect(canAssignQa(teamLead)).toBe(true);
    });

    it("team lead can manage teams under the documented role policy", () => {
      expect(can(teamLead, "teams:manage")).toBe(true);
      expect(canManageTeam(teamLead)).toBe(true);
    });

    it("team lead cannot manage organization", () => {
      expect(can(teamLead, "organization:manage")).toBe(false);
      expect(can(teamLead, "members:manage")).toBe(false);
      expect(can(teamLead, "settings:manage")).toBe(false);
      expect(can(teamLead, "members:invite")).toBe(false);
    });

    it("team lead cannot manage billing", () => {
      expect(can(teamLead, "billing:manage")).toBe(false);
      expect(can(teamLead, "organization:delete")).toBe(false);
    });
  });

  describe("Developer role", () => {
    it("developer can assign QA from own tasks", () => {
      expect(can(developer, "task:assign_qa")).toBe(true);
    });

    it("developer cannot assign tasks to others", () => {
      expect(can(developer, "task:assign")).toBe(false);
      expect(can(developer, "task:create")).toBe(false);
      expect(can(developer, "task:edit_any")).toBe(false);
      expect(can(developer, "weekly_plan:manage")).toBe(false);
    });

    it("developer cannot manage members or teams", () => {
      expect(can(developer, "members:invite")).toBe(false);
      expect(can(developer, "teams:manage")).toBe(false);
      expect(canManageTeam(developer)).toBe(false);
    });
  });

  describe("QA role", () => {
    const qa: Person = {
      id: "p7", orgId: "org1", authUserId: null, name: "QA",
      email: "qa@test.com", role: "qa", avatarUrl: null,
      communicationProfile: {}, active: true, createdAt: new Date(), updatedAt: new Date(),
    };

    it("QA cannot assign tasks", () => {
      expect(can(qa, "task:assign")).toBe(false);
      expect(can(qa, "task:create")).toBe(false);
      expect(can(qa, "task:edit_any")).toBe(false);
    });

    it("QA can view projects and tasks", () => {
      expect(can(qa, "project:view")).toBe(true);
      expect(can(qa, "task:view")).toBe(true);
      expect(can(qa, "task:edit_own")).toBe(true);
    });

    it("QA cannot manage organization", () => {
      expect(can(qa, "members:invite")).toBe(false);
      expect(can(qa, "teams:manage")).toBe(false);
      expect(canManageSettings(qa)).toBe(false);
    });
  });

  describe("RBAC matrix - canManageTeam", () => {
    const owner: Person = { ...ceo, role: "owner" };
    it("owners, CEOs, admins, managers and team leads can manage teams", () => {
      expect(canManageTeam(owner)).toBe(true);
      expect(canManageTeam(ceo)).toBe(true);
      expect(canManageTeam(admin)).toBe(true);
      expect(canManageTeam({ ...ceo, role: "manager" })).toBe(true);
      expect(canManageTeam({ ...ceo, role: "team_lead" })).toBe(true);
      expect(canManageTeam(developer)).toBe(false);
      expect(canManageTeam({ ...ceo, role: "qa" })).toBe(false);
    });
  });
});
