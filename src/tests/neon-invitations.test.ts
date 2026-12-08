import { describe, expect, it, vi } from "vitest";
import {
  NeonInvitations,
  type NeonInviteStore,
} from "@/application/neon-invitations";
import type { NeonInvitationProvider } from "@/infrastructure/invitations/neon-client";
import {
  NeonInviteError,
  type NeonActor,
  type NeonInvitationLink,
  type NeonInvitation,
} from "@/domain/invites/neon";
function setup() {
  const actor: NeonActor = {
    id: "sender",
    email: "admin@example.test",
    name: "Admin",
    emailVerified: true,
    personId: "person",
    orgId: "org",
    role: "admin",
    active: true,
  };
  const records = new Map<string, NeonInvitationLink>(),
    native = new Map<string, NeonInvitation>();
  let organization = {
    orgId: "org",
    authBase: "https://auth.example.test",
    neonOrgId: "native-org",
  };
  const queues = new Map<string, Promise<unknown>>();
  const store: NeonInviteStore = {
    locked: async (org, fn) => {
      const previous = queues.get(org) ?? Promise.resolve();
      const next = previous.catch(() => {}).then(() => fn(store));
      queues.set(org, next);
      try {
        return await next;
      } finally {
        if (queues.get(org) === next) queues.delete(org);
      }
    },
    actor: vi.fn(async () => actor),
    organization: vi.fn(async () => ({ name: "Our Org", slug: "our-org" })),
    organizationLink: vi.fn(async () => organization),
    saveOrganizationLink: vi.fn(
      async (_a, authBase, neonOrgId) =>
        (organization = { orgId: actor.orgId, authBase, neonOrgId }),
    ),
    recipient: vi.fn(async () => {}),
    adminTarget: vi.fn(async () => ({
      id: "target",
      email: "member@example.test",
      role: "admin",
      authUserId: "recipient",
    })),
    pending: vi.fn(
      async (_o, email, purpose) =>
        [...records.values()].find(
          (r) =>
            r.email === email &&
            r.purpose === purpose &&
            ["preparing", "sent"].includes(r.state),
        ) ?? null,
    ),
    prepare: vi.fn(async (a, authBase, email, role, teamId, targetPersonId) => {
      const record: NeonInvitationLink = {
        id: "link",
        orgId: a.orgId,
        authBase,
        inviteId: targetPersonId ? null : "link",
        targetPersonId: targetPersonId ?? null,
        purpose: targetPersonId ? "admin_access" : "member",
        email,
        role,
        teamId,
        createdBy: a.personId,
        inviterAuthId: a.id,
        neonInvitationId: null,
        state: "preparing",
        expiresAt: new Date(Date.now() + 7 * 86400000),
      };
      records.set(record.id, record);
      return record;
    }),
    bind: vi.fn(async (r, inv) => {
      const current = records.get(r.id)!;
      current.neonInvitationId = inv.id;
      current.expiresAt = new Date(
        Math.min(current.expiresAt.getTime(), inv.expiresAt.getTime()),
      );
      if (current.state === "preparing") current.state = "sent";
      return current;
    }),
    fail: vi.fn(async (r) => {
      records.get(r.id)!.state = "failed";
    }),
    acceptedInvitation: vi.fn(async (id, authUserId) => {
      const invitation = native.get(id);
      return invitation?.status === "accepted" && authUserId === "recipient"
        ? invitation
        : null;
    }),
    byNative: vi.fn(
      async (base, id) =>
        [...records.values()].find(
          (r) => r.authBase === base && r.neonInvitationId === id,
        ) ?? null,
    ),
    recover: vi.fn(
      async (base, inv) =>
        [...records.values()].find(
          (r) =>
            r.authBase === base &&
            r.email === inv.email &&
            !r.neonInvitationId &&
            r.state === "preparing",
        ) ?? null,
    ),
    byId: vi.fn(async (org, id) => {
      const r = records.get(id);
      return r && r.orgId === org ? r : null;
    }),
    acceptLocal: vi.fn(async (r) => {
      records.get(r.id)!.state = "accepted";
      return { name: "Our Org" };
    }),
    revokeLocal: vi.fn(async (r) => {
      records.get(r.id)!.state = "revoked";
    }),
  };
  const provider: NeonInvitationProvider = {
    authBase: organization.authBase,
    user: vi.fn(async () => actor),
    organizations: vi.fn(async () => []),
    createOrganization: vi.fn(async () => ({
      id: "native-org",
      name: "Our Org",
      slug: "kept-org",
    })),
    organization: vi.fn(async () => ({
      id: "native-org",
      name: "Our Org",
      slug: "kept-org",
      members: [{ id: "native-member", userId: "sender", role: "owner" }],
    })),
    invitations: vi.fn(async () => [...native.values()]),
    invite: vi.fn(async (organizationId, email, role) => {
      const inv = {
        id: "native-invite",
        organizationId,
        email,
        role,
        status: "pending",
        inviterId: actor.id,
        expiresAt: new Date(Date.now() + 2 * 86400000),
      };
      native.set(inv.id, inv);
      return inv;
    }),
    invitation: vi.fn(async (id) => {
      const inv = native.get(id);
      if (!inv) throw new NeonInviteError("Not found", 404);
      if (inv.status !== "pending")
        throw new NeonInviteError("Invitation is not pending", 400);
      return inv;
    }),
    sendEmailConfirmation: vi.fn(async () => {}),
    confirmEmail: vi.fn(async () => {}),
    accept: vi.fn(async (id) => {
      native.get(id)!.status = "accepted";
    }),
    cancel: vi.fn(async (id) => {
      native.get(id)!.status = "canceled";
    }),
    promote: vi.fn(async () => {}),
  };
  const service = new NeonInvitations(store, provider);
  const recipient = () =>
    vi.mocked(provider.user).mockResolvedValue({
      id: "recipient",
      email: "member@example.test",
      name: "Member",
      emailVerified: true,
    });
  return { service, store, provider, records, native, actor, recipient };
}
describe("Neon invitation orchestration", () => {
  it("keeps Team Lead in Kept while Neon sends a member invitation", async () => {
    const { service, provider } = setup();
    const result = await service.send({
      email: " Member@Example.test ",
      role: "team_lead",
    });
    expect(result.role).toBe("team_lead");
    expect(result.email).toBe("member@example.test");
    expect(provider.invite).toHaveBeenCalledWith(
      "native-org",
      "member@example.test",
      "member",
    );
    expect(result.expiresAt.getTime()).toBeLessThan(Date.now() + 3 * 86400000);
  });
  it.each(["developer", "team_lead", "qa", "bd"])(
    "denies inviting as %s before calling Neon",
    async (role) => {
      const { service, actor, provider } = setup();
      actor.role = role;
      await expect(
        service.send({ email: "member@example.test" }),
      ).rejects.toMatchObject({ status: 403 });
      expect(provider.invite).not.toHaveBeenCalled();
    },
  );
  it.each([
    { email: "bad" },
    { email: "member@example.test", role: "owner" },
    { email: "member@example.test", orgId: "other" },
    { email: "member@example.test", teamId: "not-a-uuid" },
  ])("rejects invalid and browser-supplied identity fields", async (input) => {
    const { service, provider } = setup();
    await expect(service.send(input)).rejects.toThrow();
    expect(provider.invite).not.toHaveBeenCalled();
  });
  it("allows an authenticated authorized admin to invite without a separate sender verification step", async () => {
    const { service, provider } = setup();
    vi.mocked(provider.user).mockResolvedValue({
      id: "sender",
      email: "admin@example.test",
      name: "Admin",
      emailVerified: false,
    });
    await expect(
      service.send({ email: "member@example.test" }),
    ).resolves.toMatchObject({ email: "member@example.test", state: "sent" });
    expect(provider.invite).toHaveBeenCalledOnce();
  });
  it("does not send when the selected team is from another tenant", async () => {
    const { service, store, provider } = setup();
    vi.mocked(store.recipient).mockRejectedValue(
      new NeonInviteError("Team not found", 404),
    );
    await expect(
      service.send({ email: "member@example.test" }),
    ).rejects.toMatchObject({ status: 404 });
    expect(provider.invite).not.toHaveBeenCalled();
  });
  it("does not send a second email on retries", async () => {
    const { service, provider } = setup();
    await service.send({ email: "member@example.test" });
    await service.send({ email: "member@example.test" });
    expect(provider.invite).toHaveBeenCalledTimes(1);
  });
  it("serializes concurrent sends into a single Neon email", async () => {
    const { service, provider } = setup();
    await Promise.all([
      service.send({ email: "member@example.test" }),
      service.send({ email: "member@example.test" }),
    ]);
    expect(provider.invite).toHaveBeenCalledTimes(1);
  });
  it("recovers a successful native invite after the local binding write failed", async () => {
    const { service, provider, store } = setup();
    vi.mocked(store.bind).mockRejectedValueOnce(
      new Error("temporary database failure"),
    );
    await expect(
      service.send({ email: "member@example.test" }),
    ).rejects.toThrow();
    await expect(
      service.send({ email: "member@example.test" }),
    ).resolves.toMatchObject({ state: "sent" });
    expect(provider.invite).toHaveBeenCalledTimes(1);
  });
  it("preserves ambiguous delivery outcomes for retries without falling back", async () => {
    const { service, provider, store, records } = setup();
    vi.mocked(provider.invite).mockRejectedValueOnce(
      new NeonInviteError("uncertain", 503, true),
    );
    await expect(
      service.send({ email: "member@example.test" }),
    ).rejects.toMatchObject({ status: 503 });
    expect(store.fail).not.toHaveBeenCalled();
    expect(records.get("link")?.state).toBe("preparing");
  });
  it("releases local reservations on definitive provider failures", async () => {
    const { service, provider, records } = setup();
    vi.mocked(provider.invite).mockRejectedValueOnce(
      new NeonInviteError("disabled", 400),
    );
    await expect(
      service.send({ email: "member@example.test" }),
    ).rejects.toThrow();
    expect(records.get("link")?.state).toBe("failed");
  });
  it.each([true, false])(
    "rejects the wrong recipient (emailVerified=%s) before accepting or granting membership",
    async (emailVerified) => {
      const { service, provider, store } = setup();
      await service.send({ email: "member@example.test" });
      vi.mocked(provider.user).mockResolvedValue({
        id: "other-user",
        email: "other@example.test",
        name: "Other",
        emailVerified,
      });
      await expect(service.accept("native-invite")).rejects.toMatchObject({
        status: 403,
      });
      expect(provider.accept).not.toHaveBeenCalled();
      expect(store.acceptLocal).not.toHaveBeenCalled();
    },
  );
  it("lets the signed-in recipient preview and accept without a separate Kept verification step", async () => {
    const { service, provider, store } = setup();
    await service.send({ email: "member@example.test", role: "team_lead" });
    const recipient = {
      id: "recipient",
      email: "member@example.test",
      name: "Member",
      emailVerified: false,
    };
    vi.mocked(provider.user).mockResolvedValue(recipient);
    await expect(service.preview("native-invite")).resolves.toMatchObject({
      organizationName: "Our Org",
      role: "team_lead",
      accepted: false,
    });
    expect(provider.accept).not.toHaveBeenCalled();
    await expect(service.accept("native-invite")).resolves.toMatchObject({
      role: "team_lead",
    });
    expect(provider.accept).toHaveBeenCalledTimes(1);
    expect(provider.accept).toHaveBeenCalledWith("native-invite");
    expect(store.acceptLocal).toHaveBeenCalledWith(
      expect.anything(),
      recipient,
    );
    expect(recipient.emailVerified).toBe(false);
  });
  it("never grants Kept membership if Neon rejects the recipient acceptance", async () => {
    const { service, provider, store } = setup();
    await service.send({ email: "member@example.test" });
    vi.mocked(provider.user).mockResolvedValue({
      id: "recipient",
      email: "member@example.test",
      name: "Member",
      emailVerified: false,
    });
    vi.mocked(provider.accept).mockRejectedValue(
      new NeonInviteError("Provider denied acceptance", 403),
    );
    await expect(service.accept("native-invite")).rejects.toMatchObject({
      status: 403,
    });
    expect(store.acceptLocal).not.toHaveBeenCalled();
  });
  it("accepts once, retaining the server-stored role and handling replay safely", async () => {
    const { service, provider, store, recipient } = setup();
    await service.send({ email: "member@example.test", role: "team_lead" });
    recipient();
    await expect(service.accept("native-invite")).resolves.toMatchObject({
      role: "team_lead",
    });
    await service.accept("native-invite");
    expect(provider.accept).toHaveBeenCalledTimes(1);
    expect(store.acceptLocal).toHaveBeenCalledTimes(1);
  });
  it("uses Neon confirmation inside acceptance and keeps the assigned Kept role", async () => {
    const { service, provider, store, recipient } = setup();
    await service.send({ email: "member@example.test", role: "team_lead" });
    recipient();
    await service.sendEmailConfirmation("native-invite");
    expect(provider.sendEmailConfirmation).toHaveBeenCalledOnce();
    expect(provider.accept).not.toHaveBeenCalled();
    await expect(
      service.confirmEmailAndAccept("native-invite", "123456"),
    ).resolves.toMatchObject({ role: "team_lead", purpose: "member" });
    expect(provider.confirmEmail).toHaveBeenCalledWith("123456");
    expect(provider.accept).toHaveBeenCalledOnce();
    expect(store.acceptLocal).toHaveBeenCalledOnce();
  });
  it("does not accept or grant membership when Neon rejects confirmation", async () => {
    const { service, provider, store, recipient } = setup();
    await service.send({ email: "member@example.test" });
    recipient();
    vi.mocked(provider.confirmEmail).mockRejectedValue(
      new NeonInviteError("Invalid code", 400),
    );
    await expect(
      service.confirmEmailAndAccept("native-invite", "123456"),
    ).rejects.toMatchObject({ status: 400 });
    expect(provider.accept).not.toHaveBeenCalled();
    expect(store.acceptLocal).not.toHaveBeenCalled();
  });
  it("never sends a confirmation to a different signed-in recipient", async () => {
    const { service, provider } = setup();
    await service.send({ email: "member@example.test" });
    await expect(
      service.sendEmailConfirmation("native-invite"),
    ).rejects.toMatchObject({ status: 403 });
    expect(provider.sendEmailConfirmation).not.toHaveBeenCalled();
  });
  it.each(["revoked", "expired", "foreign-auth", "unknown"])(
    "refuses confirmation for %s invitation",
    async (mode) => {
      const { service, provider, records, recipient } = setup();
      await service.send({ email: "member@example.test" });
      recipient();
      const link = records.get("link")!;
      if (mode === "revoked") link.state = "revoked";
      if (mode === "expired") link.expiresAt = new Date(1);
      if (mode === "foreign-auth")
        link.authBase = "https://different-auth.example.test";
      await expect(
        service.sendEmailConfirmation(
          mode === "unknown" ? "unknown" : "native-invite",
        ),
      ).rejects.toThrow();
      expect(provider.sendEmailConfirmation).not.toHaveBeenCalled();
    },
  );
  it("finishes an already accepted native invitation without calling the pending-only lookup", async () => {
    const { service, provider, store, native, recipient } = setup();
    await service.send({ email: "member@example.test", role: "team_lead" });
    recipient();
    native.get("native-invite")!.status = "accepted";
    await expect(service.preview("native-invite")).resolves.toMatchObject({
      role: "team_lead",
      accepted: false,
    });
    await expect(service.accept("native-invite")).resolves.toMatchObject({
      role: "team_lead",
    });
    expect(provider.invitation).not.toHaveBeenCalled();
    expect(provider.accept).not.toHaveBeenCalled();
    expect(store.acceptLocal).toHaveBeenCalledOnce();
  });
  it("does not recover accepted membership from a different invitation organization", async () => {
    const { service, provider, store, native, recipient } = setup();
    await service.send({ email: "member@example.test" });
    recipient();
    const invitation = native.get("native-invite")!;
    invitation.status = "accepted";
    invitation.organizationId = "foreign-org";
    await expect(service.accept("native-invite")).rejects.toMatchObject({
      status: 403,
    });
    expect(provider.accept).not.toHaveBeenCalled();
    expect(store.acceptLocal).not.toHaveBeenCalled();
  });
  it("does not grant membership when native acceptance has no committed matching member", async () => {
    const { service, provider, store, recipient } = setup();
    await service.send({ email: "member@example.test" });
    recipient();
    vi.mocked(store.acceptedInvitation).mockResolvedValue(null);
    await expect(service.accept("native-invite")).rejects.toMatchObject({
      status: 503,
    });
    expect(provider.accept).toHaveBeenCalledOnce();
    expect(store.acceptLocal).not.toHaveBeenCalled();
  });
  it("recovers native acceptance after a failed local commit", async () => {
    const { service, provider, store, recipient } = setup();
    await service.send({ email: "member@example.test" });
    recipient();
    vi.mocked(store.acceptLocal).mockRejectedValueOnce(
      new Error("database failed"),
    );
    await expect(service.accept("native-invite")).rejects.toThrow();
    await service.accept("native-invite");
    expect(provider.accept).toHaveBeenCalledTimes(1);
  });
  it.each(["revoked", "expired", "foreign-org"])(
    "blocks %s invitations",
    async (mode) => {
      const { service, provider, store, records, native, recipient } = setup();
      await service.send({ email: "member@example.test" });
      recipient();
      if (mode === "revoked") records.get("link")!.state = "revoked";
      if (mode === "expired") records.get("link")!.expiresAt = new Date(1);
      if (mode === "foreign-org")
        native.get("native-invite")!.organizationId = "other";
      await expect(service.accept("native-invite")).rejects.toThrow();
      expect(store.acceptLocal).not.toHaveBeenCalled();
      expect(provider.accept).not.toHaveBeenCalled();
    },
  );
  it("keeps local revocation effective if Neon cancellation is unavailable", async () => {
    const { service, provider, records } = setup();
    await service.send({ email: "member@example.test" });
    vi.mocked(provider.cancel).mockRejectedValueOnce(new Error("network"));
    expect(await service.revoke("link")).toMatchObject({ success: true });
    expect(records.get("link")?.state).toBe("revoked");
  });
  it("gives existing administrators a separate native invitation without adding a member", async () => {
    const { service, provider, store } = setup();
    await service.enableAdmin("target");
    expect(store.prepare).toHaveBeenCalledWith(
      expect.anything(),
      provider.authBase,
      "member@example.test",
      "admin",
      null,
      "target",
    );
    expect(provider.invite).toHaveBeenCalledWith(
      "native-org",
      "member@example.test",
      "admin",
    );
  });
  it("does not link an organization from a different auth project", async () => {
    const { service, store, provider } = setup();
    vi.mocked(store.organizationLink).mockResolvedValue({
      orgId: "org",
      authBase: "https://different.example.test",
      neonOrgId: "native-org",
    });
    await expect(
      service.send({ email: "member@example.test" }),
    ).rejects.toMatchObject({ status: 409 });
    expect(provider.invite).not.toHaveBeenCalled();
  });
  it("does not accept unbound native invitations created outside Kept", async () => {
    const { service, native, recipient, provider, store } = setup();
    recipient();
    native.set("outside", {
      id: "outside",
      organizationId: "native-org",
      email: "member@example.test",
      role: "admin",
      inviterId: "someone",
      status: "pending",
      expiresAt: new Date(Date.now() + 86400000),
    });
    await expect(service.accept("outside")).rejects.toMatchObject({
      status: 409,
    });
    expect(provider.accept).not.toHaveBeenCalled();
    expect(store.acceptLocal).not.toHaveBeenCalled();
  });
});
