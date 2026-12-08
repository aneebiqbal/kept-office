import { eq, and, isNull } from "drizzle-orm";
import type { BreakSession, NewBreakSession } from "@/domain/breaks/break-session";
import type { BreakSessionRepository } from "@/infrastructure/repositories/contracts/break";
import { getDb } from "@/infrastructure/db";
import { breakSessions } from "@/infrastructure/db/schema";
import { generateId } from "@/lib/utils";

function rowToBreakSession(row: typeof breakSessions.$inferSelect): BreakSession {
  return {
    id: row.id,
    orgId: row.orgId,
    personId: row.personId,
    startedAt: row.startedAt,
    endedAt: row.endedAt,
    createdAt: row.createdAt,
  };
}

export class PostgresBreakSessionRepository implements BreakSessionRepository {
  private db = getDb();

  async getById(id: string): Promise<BreakSession | null> {
    const rows = await this.db.select().from(breakSessions).where(eq(breakSessions.id, id)).limit(1);
    return rows[0] ? rowToBreakSession(rows[0]) : null;
  }

  async getActiveByPerson(personId: string): Promise<BreakSession | null> {
    const rows = await this.db.select().from(breakSessions)
      .where(and(eq(breakSessions.personId, personId), isNull(breakSessions.endedAt)))
      .limit(1);
    return rows[0] ? rowToBreakSession(rows[0]) : null;
  }

  async getByPerson(personId: string): Promise<BreakSession[]> {
    const rows = await this.db.select().from(breakSessions)
      .where(eq(breakSessions.personId, personId));
    return rows.map(rowToBreakSession);
  }

  async getActiveByOrg(orgId: string): Promise<BreakSession[]> {
    const rows = await this.db.select().from(breakSessions)
      .where(and(eq(breakSessions.orgId, orgId), isNull(breakSessions.endedAt)));
    return rows.map(rowToBreakSession);
  }

  async create(data: NewBreakSession): Promise<BreakSession> {
    const rows = await this.db.insert(breakSessions).values({
      id: generateId(),
      orgId: data.orgId,
      personId: data.personId,
      startedAt: data.startedAt,
    }).returning();
    return rowToBreakSession(rows[0]);
  }

  async endBreak(id: string): Promise<BreakSession> {
    const rows = await this.db.update(breakSessions)
      .set({ endedAt: new Date() })
      .where(eq(breakSessions.id, id))
      .returning();
    return rowToBreakSession(rows[0]);
  }
}
