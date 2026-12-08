import { eq, and, desc } from "drizzle-orm";
import type { WeeklyPlan } from "@/domain/plans/weekly-plan";
import type { WeeklyPlanRepository } from "@/infrastructure/repositories/contracts/weekly-plan";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { weeklyPlans } from "@/infrastructure/db/schema";

function rowToPlan(row: typeof weeklyPlans.$inferSelect): WeeklyPlan {
  return {
    id: row.id,
    orgId: row.orgId,
    weekStart: row.weekStart,
    status: row.status as WeeklyPlan["status"],
    createdBy: row.createdBy,
    publishedAt: row.publishedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class PostgresWeeklyPlanRepository implements WeeklyPlanRepository {
  private db = getDb();

  async getByOrgAndWeek(orgId: string, weekStart: string, db?: DbRunner): Promise<WeeklyPlan | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(weeklyPlans)
      .where(and(eq(weeklyPlans.orgId, orgId), eq(weeklyPlans.weekStart, weekStart)))
      .limit(1);
    return rows[0] ? rowToPlan(rows[0]) : null;
  }

  async getByOrgId(orgId: string, db?: DbRunner): Promise<WeeklyPlan[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(weeklyPlans)
      .where(eq(weeklyPlans.orgId, orgId))
      .orderBy(desc(weeklyPlans.weekStart));
    return rows.map(rowToPlan);
  }

  async getOrCreate(orgId: string, weekStart: string, createdBy: string, db?: DbRunner): Promise<WeeklyPlan> {
    const existing = await this.getByOrgAndWeek(orgId, weekStart, db);
    if (existing) return existing;
    const runner = db ?? this.db;
    try {
      const rows = await runner.insert(weeklyPlans).values({
        orgId,
        weekStart,
        createdBy,
        status: "draft",
      }).returning();
      return rowToPlan(rows[0]);
    } catch {
      const raced = await this.getByOrgAndWeek(orgId, weekStart, db);
      if (!raced) throw new Error("Failed to create weekly plan");
      return raced;
    }
  }

  async publish(id: string, db?: DbRunner): Promise<WeeklyPlan> {
    const runner = db ?? this.db;
    const rows = await runner.update(weeklyPlans)
      .set({ status: "published", publishedAt: new Date(), updatedAt: new Date() })
      .where(eq(weeklyPlans.id, id))
      .returning();
    if (!rows[0]) throw new Error(`Weekly plan ${id} not found`);
    return rowToPlan(rows[0]);
  }
}
