import { eq, and, desc, sql } from "drizzle-orm";
import type { WorkSession, NewWorkSession, WorkSessionRepository } from "@/infrastructure/repositories/contracts/work-session";
import { getDb } from "@/infrastructure/db";
import { workSessions } from "@/infrastructure/db/schema";

function rowToWorkSession(row: typeof workSessions.$inferSelect): WorkSession {
  return {
    id: row.id,
    orgId: row.orgId,
    personId: row.personId,
    workDate: row.workDate,
    checkedInAt: row.checkedInAt,
    dayClosedAt: row.dayClosedAt,
    checkedOutAt: row.checkedOutAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PostgresWorkSessionRepository implements WorkSessionRepository {
  private db = getDb();

  async getById(id: string): Promise<WorkSession | null> {
    const rows = await this.db.select().from(workSessions)
      .where(eq(workSessions.id, id))
      .limit(1);
    return rows[0] ? rowToWorkSession(rows[0]) : null;
  }

  async getByPersonAndDate(personId: string, workDate: string): Promise<WorkSession | null> {
    const rows = await this.db.select().from(workSessions)
      .where(and(eq(workSessions.personId, personId), eq(workSessions.workDate, workDate)))
      .limit(1);
    return rows[0] ? rowToWorkSession(rows[0]) : null;
  }

  async getByPersonAndDateRange(personId: string, startDate: string, endDate: string): Promise<WorkSession[]> {
    const rows = await this.db.select().from(workSessions)
      .where(and(
        eq(workSessions.personId, personId),
        sql`${workSessions.workDate} >= ${startDate}`,
        sql`${workSessions.workDate} <= ${endDate}`,
      ))
      .orderBy(desc(workSessions.workDate));
    return rows.map(rowToWorkSession);
  }

  async getByOrgAndDate(orgId: string, workDate: string): Promise<WorkSession[]> {
    const rows = await this.db.select().from(workSessions)
      .where(and(eq(workSessions.orgId, orgId), eq(workSessions.workDate, workDate)));
    return rows.map(rowToWorkSession);
  }

  async getUnclosedByPerson(personId: string, beforeDate: string): Promise<WorkSession[]> {
    const rows = await this.db.select().from(workSessions)
      .where(and(
        eq(workSessions.personId, personId),
        sql`${workSessions.workDate} < ${beforeDate}`,
        sql`${workSessions.checkedOutAt} IS NULL`,
      ))
      .orderBy(desc(workSessions.workDate));
    return rows.map(rowToWorkSession);
  }

  async create(data: NewWorkSession): Promise<WorkSession> {
    const rows = await this.db.insert(workSessions).values({
      orgId: data.orgId,
      personId: data.personId,
      workDate: data.workDate,
      checkedInAt: data.checkedInAt,
    }).returning();
    return rowToWorkSession(rows[0]);
  }

  async markDayClosed(id: string, at: Date): Promise<WorkSession> {
    const rows = await this.db.update(workSessions)
      .set({ dayClosedAt: at, updatedAt: new Date() })
      .where(eq(workSessions.id, id))
      .returning();
    return rowToWorkSession(rows[0]);
  }

  async markCheckedOut(id: string, at: Date): Promise<WorkSession> {
    const rows = await this.db.update(workSessions)
      .set({ checkedOutAt: at, updatedAt: new Date() })
      .where(eq(workSessions.id, id))
      .returning();
    return rowToWorkSession(rows[0]);
  }

  async markResolved(id: string, at: Date, _note?: string | null): Promise<WorkSession> {
    const rows = await this.db.update(workSessions)
      .set({ dayClosedAt: at, checkedOutAt: at, updatedAt: new Date() })
      .where(eq(workSessions.id, id))
      .returning();
    return rowToWorkSession(rows[0]);
  }
}
