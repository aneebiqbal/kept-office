import { eq, inArray } from "drizzle-orm";
import type { Person, NewPerson } from "@/domain/organization/organization";
import type { PersonRepository } from "@/infrastructure/repositories/contracts/person";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { people } from "@/infrastructure/db/schema";

function rowToPerson(row: typeof people.$inferSelect): Person {
  return {
    id: row.id,
    orgId: row.orgId,
    authUserId: row.authUserId,
    name: row.name,
    email: row.email,
    role: row.role as Person["role"],
    avatarUrl: row.avatarUrl,
    communicationProfile: row.communicationProfile as Record<string, unknown>,
    active: row.active,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PostgresPersonRepository implements PersonRepository {
  private db = getDb();

  async getById(id: string, db?: DbRunner): Promise<Person | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(people).where(eq(people.id, id)).limit(1);
    return rows[0] ? rowToPerson(rows[0]) : null;
  }

  async getByIds(ids: string[], db?: DbRunner): Promise<Map<string, Person>> {
    if (ids.length === 0) return new Map();
    const runner = db ?? this.db;
    const rows = await runner.select().from(people).where(inArray(people.id, ids));
    const map = new Map<string, Person>();
    for (const row of rows) {
      map.set(row.id, rowToPerson(row));
    }
    return map;
  }

  async getByEmail(email: string, db?: DbRunner): Promise<Person | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(people).where(eq(people.email, email)).limit(1);
    return rows[0] ? rowToPerson(rows[0]) : null;
  }

  async getByOrgId(orgId: string, db?: DbRunner): Promise<Person[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(people).where(eq(people.orgId, orgId));
    return rows.map(rowToPerson);
  }

  async getByAuthId(authUserId: string, db?: DbRunner): Promise<Person | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(people).where(eq(people.authUserId, authUserId)).limit(1);
    return rows[0] ? rowToPerson(rows[0]) : null;
  }

  async update(id: string, data: Partial<Pick<Person, "orgId" | "role" | "name" | "active" | "authUserId">>, db?: DbRunner): Promise<Person> {
    const runner = db ?? this.db;
    const rows = await runner.update(people)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(people.id, id))
      .returning();
    return rowToPerson(rows[0]);
  }

  async create(data: NewPerson, db?: DbRunner): Promise<Person> {
    const runner = db ?? this.db;
    const rows = await runner.insert(people).values({
      orgId: data.orgId,
      authUserId: data.authUserId ?? null,
      name: data.name,
      email: data.email,
      role: data.role,
      avatarUrl: data.avatarUrl ?? null,
      communicationProfile: data.communicationProfile ?? {},
    }).returning();
    return rowToPerson(rows[0]);
  }
}
