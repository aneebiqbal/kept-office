import type { OrganizationInvite, NewOrganizationInvite } from "@/domain/invites/invite";
import type { OrganizationInviteRepository } from "@/infrastructure/repositories/contracts/invite";
import { generateId } from "@/lib/utils";

export class MockOrganizationInviteRepository implements OrganizationInviteRepository {
  private invites: Map<string, OrganizationInvite> = new Map();

  async getById(id: string): Promise<OrganizationInvite | null> {
    return this.invites.get(id) ?? null;
  }

  async getByTokenHash(tokenHash: string): Promise<OrganizationInvite | null> {
    for (const invite of this.invites.values()) {
      if (invite.tokenHash === tokenHash) return invite;
    }
    return null;
  }

  async getByOrgId(orgId: string): Promise<OrganizationInvite[]> {
    return [...this.invites.values()].filter((i) => i.orgId === orgId);
  }

  async getPendingByEmail(email: string): Promise<OrganizationInvite[]> {
    return [...this.invites.values()].filter(
      (i) => i.email === email && !i.acceptedAt && !i.revokedAt,
    );
  }

  async create(data: NewOrganizationInvite): Promise<OrganizationInvite> {
    const { mockBillingStore } = await import("@/infrastructure/billing");
    const { assertCapacity } = await import("@/domain/billing/billing");
    return mockBillingStore.locked(data.orgId, async u => {
      const usage = await u.usage(); assertCapacity(u.record.state, usage.members + usage.reserved);
      return this.createUnchecked(data);
    });
  }
  private async createUnchecked(data: NewOrganizationInvite): Promise<OrganizationInvite> {
    const invite: OrganizationInvite = {
      id: generateId(),
      orgId: data.orgId,
      email: data.email,
      role: data.role,
      teamId: data.teamId ?? null,
      tokenHash: data.tokenHash,
      invitedBy: data.invitedBy,
      expiresAt: data.expiresAt,
      acceptedAt: null,
      revokedAt: null,
      createdAt: new Date(),
    };
    this.invites.set(invite.id, invite);
    return invite;
  }

  async markAccepted(id: string): Promise<OrganizationInvite> {
    const invite = this.invites.get(id);
    if (!invite) throw new Error(`Invite ${id} not found`);
    invite.acceptedAt = new Date();
    return invite;
  }

  async markRevoked(id: string): Promise<OrganizationInvite> {
    const invite = this.invites.get(id);
    if (!invite) throw new Error(`Invite ${id} not found`);
    invite.revokedAt = new Date();
    return invite;
  }
}
