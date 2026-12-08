// Single source of truth for the role list. `owner` is deliberately not
// invitable — it can only be granted through the owner-only role-change path.
export const INVITABLE_ROLES = [
  "ceo",
  "admin",
  "manager",
  "team_lead",
  "developer",
  "qa",
  "bd",
] as const;

export const ORGANIZATION_ROLES = ["owner", ...INVITABLE_ROLES] as const;

export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

export const ORGANIZATION_ROLE_LABELS: Record<OrganizationRole, string> = {
  owner: "Owner",
  ceo: "CEO",
  admin: "Admin",
  manager: "Manager",
  team_lead: "Team Lead",
  developer: "Developer",
  qa: "QA",
  bd: "Business Development",
};

/** Safe label lookup for externally-supplied role strings. */
export function organizationRoleLabel(role: string): string {
  return (ORGANIZATION_ROLE_LABELS as Record<string, string>)[role] ?? role;
}

export type ProjectStatus = "active" | "paused" | "completed" | "archived";

export type TaskType =
  | "project"
  | "feature"
  | "support"
  | "bug"
  | "investigation"
  | "maintenance"
  | "recurring";

export type TaskPriority = "low" | "normal" | "high" | "urgent";

export type TaskStatus =
  | "planned"
  | "active"
  | "blocked"
  | "completed"
  | "cancelled";

export type TaskSource =
  | "manual"
  | "client_message"
  | "weekly_plan"
  | "ai_suggestion"
  | "import";

export type UpdateChoice =
  | "progress"
  | "blocked"
  | "no_activity"
  | "completed";

export type WeeklyPlanStatus = "draft" | "published";

export type ProjectAssignmentRole = "owner" | "contributor";

export type TaskContextLinkKind = "knowledge" | "client_message" | "fact" | "url" | "pr";

export type BlockerStatus = "active" | "resolved";

export type CommitmentStatus =
  | "open"
  | "met"
  | "missed"
  | "withdrawn";

export type MessageDirection = "inbound" | "outbound";

export type MessageChannel = "email" | "slack" | "github";

export type ReplyDraftStatus =
  | "draft"
  | "approved"
  | "discarded"
  | "sent";

export type ClaimClass = "informational" | "verifiable" | "commitment";

export interface ClaimFlag {
  claim: string;
  class: ClaimClass;
  evidenceFound: boolean;
  evidenceRefs: string[];
}
