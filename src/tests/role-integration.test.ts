import { describe, expect, it } from "vitest";
import {
  INVITABLE_ROLES,
  ORGANIZATION_ROLE_LABELS,
  ORGANIZATION_ROLES,
  organizationRoleLabel,
  type OrganizationRole,
} from "@/domain/types";
import { EXTRA_MOCK_PERSONAS, SEED_MOCK_PERSONAS } from "@/mocks/auth-personas";
import { NAV } from "@/components/app-shell/nav";
import { neonInviteInput } from "@/domain/invites/neon";
import { can } from "@/application/authorization";
import { ROLE_OPTIONS as PERSON_ROLE_OPTIONS } from "@/app/(app)/people/[personId]/person-role-control";
import { ROLE_OPTIONS as INVITE_ROLE_OPTIONS } from "@/app/(app)/settings/members-client";

describe("role integration", () => {
  it("defines exactly the eight backend roles", () => {
    expect([...ORGANIZATION_ROLES]).toEqual([
      "owner",
      "ceo",
      "admin",
      "manager",
      "team_lead",
      "developer",
      "qa",
      "bd",
    ]);
  });

  it("owner is not invitable; the other seven are", () => {
    expect([...INVITABLE_ROLES]).toEqual([
      "ceo",
      "admin",
      "manager",
      "team_lead",
      "developer",
      "qa",
      "bd",
    ]);
  });

  it("has a label for every role and a safe fallback", () => {
    for (const role of ORGANIZATION_ROLES) {
      expect(ORGANIZATION_ROLE_LABELS[role].length).toBeGreaterThan(0);
    }
    expect(organizationRoleLabel("ceo")).toBe("CEO");
    expect(organizationRoleLabel("not-a-role")).toBe("not-a-role");
  });

  it("seed personas cover all eight roles with unique, non-colliding ids", () => {
    const roles = SEED_MOCK_PERSONAS.map((p) => p.role);
    expect([...new Set(roles)].sort()).toEqual([...ORGANIZATION_ROLES].sort());
    expect(new Set(SEED_MOCK_PERSONAS.map((p) => p.id)).size).toBe(SEED_MOCK_PERSONAS.length);

    const seedIds = new Set(SEED_MOCK_PERSONAS.map((p) => p.id));
    for (const extra of EXTRA_MOCK_PERSONAS) {
      expect(seedIds.has(extra.id)).toBe(false);
    }
  });

  it("invite domain validation accepts the seven invitable roles and rejects owner/arbitrary values", () => {
    for (const role of INVITABLE_ROLES) {
      expect(neonInviteInput.safeParse({ email: "a@b.test", role }).success).toBe(true);
    }
    expect(neonInviteInput.safeParse({ email: "a@b.test", role: "owner" }).success).toBe(false);
    expect(neonInviteInput.safeParse({ email: "a@b.test", role: "wizard" }).success).toBe(false);
  });

  it("role-change selector offers all eight roles", () => {
    expect(PERSON_ROLE_OPTIONS.map((o) => o.value)).toEqual([...ORGANIZATION_ROLES]);
  });

  it("invite selector offers the seven invitable roles (no owner)", () => {
    expect(INVITE_ROLE_OPTIONS.map((o) => o.value)).toEqual([...INVITABLE_ROLES]);
  });

  it("navigation exposes the documented items for every role", () => {
    const visible = (role: OrganizationRole) =>
      NAV.filter((n) => n.roles.includes(role)).map((n) => n.id);

    for (const role of ["owner", "ceo", "admin", "manager"] as const) {
      expect(visible(role)).toContain("settings");
      expect(visible(role)).toContain("overview");
      expect(visible(role)).toContain("people");
    }
    expect(visible("team_lead")).not.toContain("settings");
    expect(visible("team_lead")).toContain("this-week");
    expect(visible("developer")).toContain("this-week");
    expect(visible("qa")).toContain("qa-dashboard");
    expect(visible("bd")).toContain("this-week");
    expect(visible("bd")).not.toContain("settings");
    expect(visible("bd")).not.toContain("people");
  });

  it("permission matrix gives each role its documented capabilities", () => {
    const person = (role: string) => ({ id: "p", orgId: "o", role });

    for (const role of ["owner", "ceo", "admin", "manager"]) {
      expect(can(person(role), "project:create")).toBe(true);
      expect(can(person(role), "import:manage")).toBe(true);
      expect(can(person(role), "settings:manage")).toBe(true);
    }

    // Owner-only capability.
    expect(can(person("owner"), "organization:delete")).toBe(true);
    for (const role of ["ceo", "admin", "manager", "team_lead", "developer", "qa", "bd"]) {
      expect(can(person(role), "organization:delete")).toBe(false);
    }

    // Team lead: manages work but cannot create projects.
    expect(can(person("team_lead"), "task:create")).toBe(true);
    expect(can(person("team_lead"), "project:create")).toBe(false);

    // BD: client-facing delivery, no task creation.
    expect(can(person("bd"), "project:create")).toBe(true);
    expect(can(person("bd"), "client:manage")).toBe(true);
    expect(can(person("bd"), "commitment:create")).toBe(true);
    expect(can(person("bd"), "task:create")).toBe(false);

    // Developer / QA.
    expect(can(person("developer"), "task:edit_own")).toBe(true);
    expect(can(person("developer"), "task:edit_any")).toBe(false);
    expect(can(person("qa"), "task:edit_any")).toBe(false);
  });
});
