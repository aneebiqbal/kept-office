import { eq, and, isNull } from "drizzle-orm";
import type { OrganizationInvite, NewOrganizationInvite } from "@/domain/invites/invite";
import type { OrganizationInviteRepository } from "@/infrastructure/repositories/contracts/invite";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { organizationInvites } from "@/infrastructure/db/schema";

function rowToInvite(row: typeof organizationInvites.$inferSelect): OrganizationInvite {
  return {
    id: row.id,
    orgId: row.orgId,
    email: row.email,
    role: row.role,
    teamId: row.teamId,
    tokenHash: row.tokenHash,
    invitedBy: row.invitedBy,
    expiresAt: row.expiresAt,
    acceptedAt: row.acceptedAt,
    revokedAt: row.revokedAt,
    createdAt: row.createdAt,
  };
}

export class PostgresOrganizationInviteRepository implements OrganizationInviteRepository {
  private db = getDb();

  async getById(id: string, db?: DbRunner): Promise<OrganizationInvite | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(organizationInvites).where(eq(organizationInvites.id, id)).limit(1);
    return rows[0] ? rowToInvite(rows[0]) : null;
  }

  async getByTokenHash(tokenHash: string, db?: DbRunner): Promise<OrganizationInvite | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(organizationInvites).where(eq(organizationInvites.tokenHash, tokenHash)).limit(1);
    return rows[0] ? rowToInvite(rows[0]) : null;
  }

  async getByOrgId(orgId: string, db?: DbRunner): Promise<OrganizationInvite[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(organizationInvites)
      .where(eq(organizationInvites.orgId, orgId))
      .orderBy(organizationInvites.createdAt);
    return rows.map(rowToInvite);
  }

  async getPendingByEmail(email: string, db?: DbRunner): Promise<OrganizationInvite[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(organizationInvites)
      .where(and(
        eq(organizationInvites.email, email),
        isNull(organizationInvites.acceptedAt),
        isNull(organizationInvites.revokedAt),
      ));
    return rows.map(rowToInvite);
  }

  async create(data: NewOrganizationInvite, db?: DbRunner): Promise<OrganizationInvite> {
    const runner = db ?? this.db;
    const rows = await runner.insert(organizationInvites).values({
      orgId: data.orgId,
      email: data.email,
      role: data.role,
      teamId: data.teamId ?? null,
      tokenHash: data.tokenHash,
      invitedBy: data.invitedBy,
      expiresAt: data.expiresAt,
    }).returning();
    return rowToInvite(rows[0]);
  }

  async markAccepted(id: string, db?: DbRunner): Promise<OrganizationInvite> {
    const runner = db ?? this.db;
    const rows = await runner.update(organizationInvites)
      .set({ acceptedAt: new Date() })
      .where(eq(organizationInvites.id, id))
      .returning();
    return rowToInvite(rows[0]);
  }

  async markRevoked(id: string, db?: DbRunner): Promise<OrganizationInvite> {
    const runner = db ?? this.db;
    const rows = await runner.update(organizationInvites)
      .set({ revokedAt: new Date() })
      .where(eq(organizationInvites.id, id))
      .returning();
    return rowToInvite(rows[0]);
  }
}
