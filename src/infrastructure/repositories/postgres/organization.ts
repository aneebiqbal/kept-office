import { eq, sql } from "drizzle-orm";
import type { Organization, NewOrganization } from "@/domain/organization/organization";
import type { OrganizationRepository } from "@/infrastructure/repositories/contracts/organization";
import { getAuthDb, getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { organizations } from "@/infrastructure/db/schema";

function rowToOrganization(row: typeof organizations.$inferSelect): Organization {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    timezone: row.timezone,
    trialStartedAt: row.trialStartedAt,
    trialEndsAt: row.trialEndsAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PostgresOrganizationRepository implements OrganizationRepository {
  private db = getDb();

  async getById(id: string, db?: DbRunner): Promise<Organization | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(organizations).where(eq(organizations.id, id)).limit(1);
    return rows[0] ? rowToOrganization(rows[0]) : null;
  }

  async getBySlug(slug: string, db?: DbRunner): Promise<Organization | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(organizations).where(eq(organizations.slug, slug)).limit(1);
    return rows[0] ? rowToOrganization(rows[0]) : null;
  }

  async getDefault(orgId: string, db?: DbRunner): Promise<Organization | null> {
    return this.getById(orgId, db);
  }

  async create(data: NewOrganization, db?: DbRunner): Promise<Organization> {
    const runner = db ?? this.db;
    const rows = await runner.insert(organizations).values({
      name: data.name,
      slug: data.slug,
      timezone: data.timezone,
      trialStartedAt: data.trialStartedAt ?? null,
      trialEndsAt: data.trialEndsAt ?? null,
    }).returning();
    return rowToOrganization(rows[0]);
  }

  async listOrganisationIds(): Promise<string[]> {
    const rows = (await getAuthDb().execute(sql`
      SELECT id FROM organizations ORDER BY created_at ASC
    `)) as unknown as Array<{ id: string }>;
    return rows.map((row) => row.id);
  }
}
