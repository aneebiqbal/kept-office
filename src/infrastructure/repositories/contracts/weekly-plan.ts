import type { WeeklyPlan } from "@/domain/plans/weekly-plan";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface WeeklyPlanRepository {
  getByOrgAndWeek(orgId: string, weekStart: string, db?: DbRunner): Promise<WeeklyPlan | null>;
  getByOrgId(orgId: string, db?: DbRunner): Promise<WeeklyPlan[]>;
  getOrCreate(orgId: string, weekStart: string, createdBy: string, db?: DbRunner): Promise<WeeklyPlan>;
  publish(id: string, db?: DbRunner): Promise<WeeklyPlan>;
}
