import { can } from "@/application/authorization";
import {
  NeonInviteError,
  adminRole,
  nativeRole,
  neonInviteInput,
  assertLinkedInvitation,
  type NeonActor,
  type NeonUser,
  type NeonOrganizationLink,
  type NeonInvitationLink,
  type NeonInvitation,
} from "@/domain/invites/neon";
import type { NeonInvitationProvider } from "@/infrastructure/invitations/neon-client";
export interface NeonInviteStore {
  locked<T>(
    orgId: string,
    fn: (store: NeonInviteStore) => Promise<T>,
  ): Promise<T>;
  actor(user: NeonUser): Promise<NeonActor>;
  organization(orgId: string): Promise<{ name: string; slug: string }>;
  organizationLink(orgId: string): Promise<NeonOrganizationLink | null>;
  saveOrganizationLink(
    actor: NeonActor,
    authBase: string,
    neonOrgId: string,
  ): Promise<NeonOrganizationLink>;
  recipient(orgId: string, email: string, teamId: string | null): Promise<void>;
  adminTarget(
    orgId: string,
    personId: string,
  ): Promise<{
    id: string;
    email: string;
    role: string;
    authUserId?: string | null;
  }>;
  pending(
    orgId: string,
    email: string,
    purpose: NeonInvitationLink["purpose"],
  ): Promise<NeonInvitationLink | null>;
  prepare(
    actor: NeonActor,
    authBase: string,
    email: string,
    role: string,
    teamId: string | null,
    targetPersonId?: string,
  ): Promise<NeonInvitationLink>;
  bind(
    link: NeonInvitationLink,
    invitation: NeonInvitation,
  ): Promise<NeonInvitationLink>;
  fail(link: NeonInvitationLink): Promise<void>;
  byNative(authBase: string, id: string): Promise<NeonInvitationLink | null>;
  acceptedInvitation(
    id: string,
    authUserId: string,
  ): Promise<NeonInvitation | null>;
  recover(
    authBase: string,
    invitation: NeonInvitation,
  ): Promise<NeonInvitationLink | null>;
  byId(orgId: string, id: string): Promise<NeonInvitationLink | null>;
  acceptLocal(
    link: NeonInvitationLink,
    user: NeonUser,
  ): Promise<{ name: string }>;
  revokeLocal(link: NeonInvitationLink): Promise<void>;
}
export class NeonInvitations {
  constructor(
    private store: NeonInviteStore,
    private provider: NeonInvitationProvider,
  ) {}
  private async actor() {
    const user = await this.provider.user();
    const actor = await this.store.actor(user);
    if (!actor.active || !can(actor, "members:invite"))
      throw new NeonInviteError("Forbidden", 403);
    return actor;
  }
  private checkBase(link: { authBase: string }) {
    if (link.authBase !== this.provider.authBase)
      throw new NeonInviteError(
        "This invitation belongs to a different Neon Auth project.",
        409,
      );
  }
  private async connection(actor: NeonActor) {
    return this.store.locked(actor.orgId, async (store) => {
      let link = await store.organizationLink(actor.orgId);
      if (!link) {
        const org = await store.organization(actor.orgId),
          slug = `kept-${actor.orgId}`;
        // Recover an organization created before a previous local commit failed.
        let native = (await this.provider.organizations()).find((o) => {
          if (o.slug !== slug && !o.slug.startsWith(`${slug}-`)) return false;
          let metadata = o.metadata;
          if (typeof metadata === "string") {
            try {
              metadata = JSON.parse(metadata);
            } catch {
              return false;
            }
          }
          return (
            (metadata as { keptOrgId?: string } | undefined)?.keptOrgId ===
            actor.orgId
          );
        });
        if (!native) {
          try {
            native = await this.provider.createOrganization(
              org.name,
              slug,
              actor.orgId,
            );
          } catch (error) {
            if (!(error instanceof NeonInviteError) || error.status !== 409)
              throw error;
            // An unrelated native organization must not reserve a Kept tenant's slug.
            native = await this.provider.createOrganization(
              org.name,
              `${slug}-${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`,
              actor.orgId,
            );
          }
        }
        link = await store.saveOrganizationLink(
          actor,
          this.provider.authBase,
          native.id,
        );
      }
      this.checkBase(link);
      const native = await this.provider.organization(link.neonOrgId);
      const member = native.members?.find((m) => m.userId === actor.id);
      if (native.id !== link.neonOrgId)
        throw new NeonInviteError("Neon organization ownership mismatch", 403);
      if (
        !member?.role
          .split(",")
          .some((r) => ["admin", "owner"].includes(r.trim()))
      )
        throw new NeonInviteError(
          "Ask an existing organization admin to enable your Neon invitation access from Members.",
          403,
        );
      return link;
    });
  }
  async send(input: unknown) {
    const body = neonInviteInput.parse(input),
      actor = await this.actor();
    await this.store.locked(actor.orgId, (store) =>
      store.recipient(actor.orgId, body.email, body.teamId ?? null),
    );
    const org = await this.connection(actor);
    const link = await this.store.locked(actor.orgId, async (store) => {
      await store.recipient(actor.orgId, body.email, body.teamId ?? null);
      const pending = await store.pending(actor.orgId, body.email, "member");
      if (pending) {
        if (pending.inviterAuthId !== actor.id && pending.state === "preparing")
          throw new NeonInviteError(
            "The original sender must retry this pending invitation.",
            409,
          );
        if (
          pending.role !== body.role ||
          pending.teamId !== (body.teamId ?? null)
        )
          throw new NeonInviteError(
            "An invitation with different details already exists.",
            409,
          );
        return pending;
      }
      return store.prepare(
        actor,
        this.provider.authBase,
        body.email,
        body.role,
        body.teamId ?? null,
      );
    });
    return this.deliver(link, org);
  }
  async enableAdmin(personId: string) {
    const actor = await this.actor(),
      org = await this.connection(actor);
    const target = await this.store.adminTarget(actor.orgId, personId);
    if (!adminRole(target.role))
      throw new NeonInviteError(
        "Only existing administrators can enable invitation access.",
        403,
      );
    const native = await this.provider.organization(org.neonOrgId);
    const member = native.members?.find((m) => m.userId === target.authUserId);
    if (member) {
      if (
        !member.role
          .split(",")
          .some((r) => ["admin", "owner"].includes(r.trim()))
      ) {
        if (!member.id)
          throw new NeonInviteError(
            "Neon membership details are unavailable. Try again.",
            503,
          );
        await this.provider.promote(org.neonOrgId, member.id);
      }
      return { alreadyEnabled: true as const };
    }
    const link = await this.store.locked(actor.orgId, async (store) => {
      const target = await store.adminTarget(actor.orgId, personId);
      if (!adminRole(target.role))
        throw new NeonInviteError(
          "Only existing organization administrators can enable invitation access.",
          403,
        );
      const pending = await store.pending(
        actor.orgId,
        target.email,
        "admin_access",
      );
      return (
        pending ??
        store.prepare(
          actor,
          this.provider.authBase,
          target.email,
          target.role,
          null,
          target.id,
        )
      );
    });
    return this.deliver(link, org);
  }
  private async deliver(link: NeonInvitationLink, org: NeonOrganizationLink) {
    this.checkBase(link);
    this.checkBase(org);
    try {
      return await this.store.locked(link.orgId, async (store) => {
        // A committed reservation survives an ambiguous provider response. Serialize
        // delivery separately so concurrent admin clicks cannot send twice.
        const current = await store.byId(link.orgId, link.id);
        if (!current || !["preparing", "sent"].includes(current.state))
          throw new NeonInviteError("Invitation is no longer pending", 409);
        if (current.neonInvitationId) {
          const existing = await this.provider.invitation(
            current.neonInvitationId,
          );
          assertLinkedInvitation(current, org, existing);
          if (existing.status !== "pending")
            throw new NeonInviteError(
              "This Neon invitation is no longer pending.",
              409,
            );
          return current;
        }
        const pending = (await this.provider.invitations(org.neonOrgId)).find(
          (i) =>
            i.email.toLowerCase() === current.email &&
            i.status === "pending" &&
            i.expiresAt.getTime() > Date.now(),
        );
        const invitation =
          pending ??
          (await this.provider.invite(
            org.neonOrgId,
            current.email,
            nativeRole(current.role),
          ));
        assertLinkedInvitation(current, org, invitation);
        return store.bind(current, invitation);
      });
    } catch (error) {
      if (error instanceof NeonInviteError && !error.uncertain)
        await this.store.locked(link.orgId, (s) => s.fail(link));
      throw error;
    }
  }
  private async confirmationRecipient(id: string) {
    const user = await this.provider.user();
    const link = await this.store.byNative(this.provider.authBase, id);
    if (!link) throw new NeonInviteError("Invitation not found", 404);
    this.checkBase(link);
    if (link.email !== user.email)
      throw new NeonInviteError(
        "Sign in with the email address that received this invitation.",
        403,
        false,
        "INVITATION_EMAIL_MISMATCH",
      );
    const org = await this.store.organizationLink(link.orgId);
    if (!org)
      throw new NeonInviteError(
        "Organization invitation setup is unavailable.",
        503,
      );
    this.checkBase(org);
    if (
      link.state !== "sent" ||
      link.inviteRevokedAt ||
      link.inviteAcceptedAt ||
      link.expiresAt.getTime() <= Date.now()
    )
      throw new NeonInviteError("This invitation is no longer available.", 410);
    return link;
  }
  async sendEmailConfirmation(id: string) {
    await this.confirmationRecipient(id);
    await this.provider.sendEmailConfirmation();
  }
  async confirmEmailAndAccept(id: string, code: string) {
    const link = await this.confirmationRecipient(id);
    await this.provider.confirmEmail(code);
    return { ...(await this.accept(id)), purpose: link.purpose };
  }
  private async resolve(id: string) {
    const user = await this.provider.user();
    const invitation =
      (await this.store.acceptedInvitation(id, user.id)) ??
      (await this.provider.invitation(id));
    if (invitation.email.toLowerCase() !== user.email)
      throw new NeonInviteError(
        "Sign in with the email address that received this invitation.",
        403,
        false,
        "INVITATION_EMAIL_MISMATCH",
      );
    let link = await this.store.byNative(this.provider.authBase, id);
    if (!link) {
      link = await this.store.recover(this.provider.authBase, invitation);
      if (!link)
        throw new NeonInviteError(
          "This invitation is still being prepared, or was not issued by Kept. Try again shortly.",
          409,
        );
      const org = await this.store.organizationLink(link.orgId);
      if (!org)
        throw new NeonInviteError(
          "Organization invitation setup is unavailable.",
          503,
        );
      this.checkBase(org);
      assertLinkedInvitation(link, org, invitation);
      link = await this.store.locked(link.orgId, (s) =>
        s.bind(link!, invitation),
      );
    }
    this.checkBase(link);
    const org = await this.store.organizationLink(link.orgId);
    if (!org)
      throw new NeonInviteError(
        "Organization invitation setup is unavailable.",
        503,
      );
    this.checkBase(org);
    assertLinkedInvitation(link, org, invitation);
    this.assertUsable(link, invitation);
    return { user, invitation, link };
  }
  private assertUsable(link: NeonInvitationLink, invitation: NeonInvitation) {
    if (
      link.state === "revoked" ||
      link.state === "failed" ||
      link.inviteRevokedAt ||
      !["pending", "accepted"].includes(invitation.status)
    )
      throw new NeonInviteError("This invitation is no longer available.", 410);
    if (
      link.state !== "accepted" &&
      (link.expiresAt.getTime() <= Date.now() ||
        invitation.expiresAt.getTime() <= Date.now())
    )
      throw new NeonInviteError("This invitation has expired.", 410);
  }
  async preview(id: string) {
    const { link } = await this.resolve(id),
      org = await this.store.organization(link.orgId);
    return {
      organizationName: org.name,
      role: link.role,
      purpose: link.purpose,
      accepted: link.state === "accepted",
    };
  }
  async accept(id: string) {
    const { user, link } = await this.resolve(id);
    return this.store.locked(link.orgId, async (store) => {
      const current = await store.byId(link.orgId, link.id);
      if (!current) throw new NeonInviteError("Invitation not found", 404);
      const native =
        (await store.acceptedInvitation(id, user.id)) ??
        (await this.provider.invitation(id));
      const boundOrg = await store.organizationLink(current.orgId);
      if (!boundOrg)
        throw new NeonInviteError("Organization setup is unavailable", 503);
      this.checkBase(boundOrg);
      assertLinkedInvitation(current, boundOrg, native);
      this.assertUsable(current, native);
      if (current.state === "accepted")
        return {
          organizationName: (await store.organization(current.orgId)).name,
          role: current.role,
        };
      if (current.purpose === "admin_access") {
        const target = await store.adminTarget(
          current.orgId,
          current.targetPersonId!,
        );
        if (target.email !== user.email || !adminRole(target.role))
          throw new NeonInviteError(
            "Administrator access has changed. Contact your organization owner.",
            403,
          );
      }
      if (native.status === "pending") await this.provider.accept(id);
      // Neon's recipient lookup accepts pending invitations only. After acceptance,
      // confirm its committed record and this user's native membership instead.
      const confirmed = await store.acceptedInvitation(id, user.id);
      if (!confirmed)
        throw new NeonInviteError(
          "Neon has not confirmed acceptance. Retry shortly.",
          503,
          true,
        );
      const org = await store.organizationLink(current.orgId);
      if (!org)
        throw new NeonInviteError("Organization setup is unavailable.", 503);
      assertLinkedInvitation(current, org, confirmed);
      if (confirmed.status !== "accepted")
        throw new NeonInviteError(
          "Neon has not confirmed acceptance. Retry shortly.",
          503,
          true,
        );
      const organization = await store.acceptLocal(current, user);
      return { organizationName: organization.name, role: current.role };
    });
  }
  async revoke(id: string) {
    const actor = await this.actor();
    const link = await this.store.locked(actor.orgId, async (store) => {
      const record = await store.byId(actor.orgId, id);
      if (!record) throw new NeonInviteError("Invitation not found", 404);
      if (record.state === "accepted" || record.inviteAcceptedAt)
        throw new NeonInviteError("Cannot revoke an accepted invitation", 409);
      this.checkBase(record);
      await store.revokeLocal(record);
      return record;
    });
    if (link.neonInvitationId) {
      try {
        await this.provider.cancel(link.neonInvitationId);
      } catch {
        return {
          success: true,
          warning:
            "Kept access is revoked. Neon email cancellation could not be confirmed.",
        };
      }
    }
    return { success: true };
  }
}
