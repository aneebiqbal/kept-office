interface AuthPerson {
  id: string;
  orgId: string | null;
  role: string;
  active?: boolean;
}

export type Permission =
  | "organization:manage"
  | "organization:delete"
  | "billing:manage"
  | "members:invite"
  | "members:manage"
  | "members:deactivate"
  | "teams:manage"
  | "project:view"
  | "project:create"
  | "project:edit"
  | "project:assign_team"
  | "task:view"
  | "task:create"
  | "task:assign"
  | "task:assign_qa"
  | "task:edit_any"
  | "task:edit_own"
  | "task:update_own"
  | "task:cancel"
  | "weekly_plan:manage"
  | "commitment:view"
  | "commitment:create"
  | "inbox:view"
  | "people:view"
  | "people:manage"
  | "client:view"
  | "client:manage"
  | "import:manage"
  | "ai:use"
  | "ai:manage"
  | "settings:manage";

const rolePermissions: Record<string, Permission[]> = {
  owner: [
    "organization:manage", "organization:delete", "billing:manage",
    "members:invite", "members:manage", "members:deactivate",
    "teams:manage",
    "project:view", "project:create", "project:edit", "project:assign_team",
    "task:view", "task:create", "task:assign", "task:assign_qa", "task:edit_any", "task:edit_own", "task:update_own", "task:cancel",
    "weekly_plan:manage",
    "commitment:view", "commitment:create",
    "inbox:view",
    "people:view", "people:manage",
    "client:view", "client:manage",
    "import:manage",
    "ai:manage",
    "ai:use",
    "settings:manage",
  ],
  ceo: [
    "organization:manage", "billing:manage",
    "members:invite", "members:manage", "members:deactivate",
    "teams:manage",
    "project:view", "project:create", "project:edit", "project:assign_team",
    "task:view", "task:create", "task:assign", "task:assign_qa", "task:edit_any", "task:edit_own", "task:update_own", "task:cancel",
    "weekly_plan:manage",
    "commitment:view", "commitment:create",
    "inbox:view",
    "people:view", "people:manage",
    "client:view", "client:manage",
    "import:manage",
    "ai:manage",
    "ai:use",
    "settings:manage",
  ],
  admin: [
    "organization:manage",
    "members:invite", "members:manage", "members:deactivate",
    "teams:manage",
    "project:view", "project:create", "project:edit", "project:assign_team",
    "task:view", "task:create", "task:assign", "task:assign_qa", "task:edit_any", "task:edit_own", "task:update_own", "task:cancel",
    "weekly_plan:manage",
    "commitment:view", "commitment:create",
    "inbox:view",
    "people:view", "people:manage",
    "client:view", "client:manage",
    "import:manage",
    "ai:manage",
    "ai:use",
    "settings:manage",
  ],
  manager: [
    "organization:manage",
    "members:invite", "members:manage",
    "teams:manage",
    "project:view", "project:create", "project:edit", "project:assign_team",
    "task:view", "task:create", "task:assign", "task:assign_qa", "task:edit_any", "task:edit_own", "task:update_own", "task:cancel",
    "weekly_plan:manage",
    "commitment:view", "commitment:create",
    "inbox:view",
    "people:view", "people:manage",
    "client:view", "client:manage",
    "import:manage",
    "ai:manage",
    "ai:use",
    "settings:manage",
  ],
  team_lead: [
    "project:view",
    "task:view", "task:create", "task:assign", "task:assign_qa", "task:edit_any", "task:edit_own", "task:update_own", "task:cancel",
    "teams:manage",
    "weekly_plan:manage",
    "commitment:view", "commitment:create",
    "inbox:view",
    "people:view",
    "client:view",
    "ai:use",
  ],
  developer: [
    "project:view",
    "task:view", "task:edit_own", "task:update_own", "task:assign_qa",
    "commitment:view",
    "inbox:view",
    "people:view",
    "client:view",
    "ai:use",
  ],
  qa: [
    "project:view",
    "task:view", "task:edit_own", "task:update_own",
    "commitment:view",
    "inbox:view",
    "people:view",
    "client:view",
    "ai:use",
  ],
  bd: [
    "project:view", "project:create",
    "task:view",
    "commitment:view", "commitment:create",
    "inbox:view",
    "people:view",
    "client:view", "client:manage",
    "ai:use",
  ],
};

export function can(person: AuthPerson, permission: Permission): boolean {
  return rolePermissions[person.role]?.includes(permission) ?? false;
}

export function isSameOrg(person: AuthPerson, orgId: string): boolean {
  return person.orgId === orgId;
}

export function canAccessProject(person: AuthPerson, projectOrgId: string): boolean {
  return isSameOrg(person, projectOrgId) && can(person, "project:view");
}

export function canEditTask(person: AuthPerson, taskAssigneeId: string): boolean {
  if (can(person, "task:edit_any")) return true;
  return can(person, "task:edit_own") && person.id === taskAssigneeId;
}

export function isOwner(person: { role: string }): boolean {
  return person.role === "owner";
}

export function isAdmin(person: { role: string }): boolean {
  return person.role === "admin" || person.role === "manager";
}

export function isManager(person: { role: string }): boolean {
  return person.role === "owner" || person.role === "ceo" || person.role === "admin" || person.role === "manager" || person.role === "team_lead";
}

export function canManageOrganization(person: AuthPerson): boolean {
  return can(person, "organization:manage");
}

export function canManageMembers(person: AuthPerson): boolean {
  return can(person, "members:manage");
}

export function canManageTeam(person: AuthPerson): boolean {
  return can(person, "teams:manage");
}

export function canViewProject(person: AuthPerson): boolean {
  return can(person, "project:view");
}

export function canAssignProject(person: AuthPerson): boolean {
  return can(person, "project:assign_team");
}

export function canAssignTask(person: AuthPerson): boolean {
  return can(person, "task:assign");
}

export function canAssignQa(person: AuthPerson): boolean {
  return can(person, "task:assign_qa");
}

export function canViewPerson(person: AuthPerson): boolean {
  return can(person, "people:view");
}

export function canManageWeeklyPlan(person: AuthPerson): boolean {
  return can(person, "weekly_plan:manage");
}

export function canManageSettings(person: AuthPerson): boolean {
  return can(person, "settings:manage");
}
