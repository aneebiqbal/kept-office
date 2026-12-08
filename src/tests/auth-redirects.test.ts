import { describe, expect, it } from "vitest";
import {
  internalRedirect,
  inviteTokenFromPath,
  signupHrefForRedirect,
} from "@/lib/auth/redirects";

const TOKEN = "c".repeat(64);

describe("invitation redirect helpers", () => {
  it("keeps the invite token when leaving login for signup", () => {
    expect(signupHrefForRedirect(`/invite/${TOKEN}`)).toBe(
      `/signup?invite=${TOKEN}`,
    );
  });

  it("preserves non-invite internal destinations", () => {
    expect(signupHrefForRedirect("/settings/members")).toBe(
      "/signup?redirect=%2Fsettings%2Fmembers",
    );
  });

  it("keeps a Neon invitation through normal login/signup", () => {
    const destination = "/auth/accept-invitation?invitationId=native-invite";
    expect(signupHrefForRedirect(destination)).toBe(
      `/signup?redirect=${encodeURIComponent(destination)}`,
    );
  });

  it("does not append a redirect for the default destination", () => {
    expect(signupHrefForRedirect("/projects")).toBe("/signup");
  });

  it("extracts only single-segment invite tokens", () => {
    expect(inviteTokenFromPath(`/invite/${TOKEN}`)).toBe(TOKEN);
    expect(inviteTokenFromPath(`/invite/${TOKEN}?from=email`)).toBe(TOKEN);
    expect(inviteTokenFromPath("/invite/")).toBeNull();
    expect(inviteTokenFromPath("/invite/a/b")).toBeNull();
  });

  it("rejects external and protocol-relative redirects", () => {
    expect(internalRedirect("https://evil.example")).toBeNull();
    expect(internalRedirect("//evil.example")).toBeNull();
    expect(internalRedirect("/\\evil.example")).toBeNull();
    expect(internalRedirect("/settings")).toBe("/settings");
  });
});
