import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { isBillingSchemaMissing } from "@/infrastructure/billing/setup-error";
const state = vi.hoisted(() => ({
  role: "ceo",
  error: {
    code: "42P01",
    message: 'relation "organization_billing" does not exist',
  } as unknown,
  catalog: vi.fn().mockResolvedValue([]),
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "session" }) }),
}));
vi.mock("@/lib/auth/session", () => ({
  getAuthUserFromSession: async () => ({
    person: { id: "p", orgId: "org", role: state.role, active: true },
    organization: { id: "org" },
  }),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("not-found");
  },
}));
vi.mock("@/infrastructure/billing", () => ({
  billingService: () => ({
    summary: async () => {
      throw state.error;
    },
    catalog: state.catalog,
  }),
}));
import BillingPage from "@/app/(app)/settings/billing/page";
describe("missing billing migration", () => {
  it("recognizes wrapped billing-table errors", () =>
    expect(isBillingSchemaMissing({ cause: { cause: state.error } })).toBe(
      true,
    ));
  it("does not disguise unrelated missing tables or connection failures", () => {
    expect(
      isBillingSchemaMissing({
        code: "42P01",
        message: 'relation "people" does not exist',
      }),
    ).toBe(false);
    expect(isBillingSchemaMissing(new Error("connection refused"))).toBe(false);
  });
  it.each(["owner", "ceo"])(
    "shows actionable setup information for %s instead of crashing",
    async (role) => {
      state.role = role;
      state.error = {
        code: "42P01",
        message: 'relation "organization_billing" does not exist',
      };
      const html = renderToStaticMarkup(await BillingPage());
      expect(html).toContain("Billing setup is incomplete");
      expect(html).not.toContain("Something went wrong");
      expect(html).not.toContain("Subscribe</button>");
      expect(state.catalog).not.toHaveBeenCalled();
    },
  );
  it("keeps admin billing permission unchanged", async () => {
    state.role = "admin";
    await expect(BillingPage()).rejects.toThrow("not-found");
  });
  it("rethrows unrelated failures for normal error handling", async () => {
    state.role = "ceo";
    state.error = new Error("connection refused");
    await expect(BillingPage()).rejects.toThrow("connection refused");
  });
});
