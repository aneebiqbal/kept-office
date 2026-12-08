import { describe, expect, it, vi } from "vitest";
import { NAV } from "@/components/app-shell/nav";
import { canManageSettings, can } from "@/application/authorization";
const state = vi.hoisted(() => ({ user: null as unknown }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: () => ({ value: "session" }) }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));
vi.mock("@/lib/auth/session", () => ({
  getAuthUserFromSession: async () => state.user,
}));
vi.mock("@/config/container", () => ({
  withContainer: async () => ({
    todayBadge: 0,
    inboxBadge: 0,
    checkedIn: false,
    dayClosed: false,
  }),
}));
vi.mock("@/components/app-shell/app-shell", () => ({ AppShell: () => null }));
import AppLayout from "@/app/(app)/layout";
describe("admin navigation and session resolution", () => {
  it.each(["admin", "owner", "ceo", "manager"])(
    "shows Settings for %s",
    (role) => {
      const person = { id: "p", orgId: "org", role };
      expect(NAV.find((n) => n.id === "settings")?.roles).toContain(role);
      expect(canManageSettings(person)).toBe(true);
    },
  );
  it("keeps billing restricted to the existing billing administrators", () =>
    expect(
      can({ id: "p", orgId: "org", role: "admin" }, "billing:manage"),
    ).toBe(false));
  it("passes the authenticated admin role to the sidebar", async () => {
    state.user = {
      person: { id: "admin", name: "Admin", role: "admin" },
      organization: { id: "org", name: "Workspace", timezone: "UTC" },
    };
    const layout = await AppLayout({ children: null });
    expect(layout.props.role).toBe("admin");
  });
  it("redirects unresolved sessions instead of rendering a developer menu", async () => {
    state.user = null;
    await expect(AppLayout({ children: null })).rejects.toThrow(
      "redirect:/login?error=session_expired",
    );
  });
});
