import { describe, expect, it } from "vitest";
import { can } from "@/application/authorization";

const ADMIN_ROLES = ["owner", "ceo", "admin", "manager"];
const NON_ADMIN_ROLES = ["team_lead", "developer", "qa", "bd"];

function person(role: string) {
  return { id: `p-${role}`, orgId: "org-1", role };
}

describe("ai:manage permission", () => {
  for (const role of ADMIN_ROLES) {
    it(`allows ${role} to manage AI providers`, () => {
      expect(can(person(role), "ai:manage")).toBe(true);
    });
  }

  for (const role of NON_ADMIN_ROLES) {
    it(`denies ${role} the ability to manage AI providers`, () => {
      expect(can(person(role), "ai:manage")).toBe(false);
    });
  }

  it("keeps ai:use separate from ai:manage", () => {
    for (const role of [...ADMIN_ROLES, ...NON_ADMIN_ROLES]) {
      expect(can(person(role), "ai:use")).toBe(true);
    }
  });
});
