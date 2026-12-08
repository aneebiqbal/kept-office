import type { WeeklyPlanStatus } from "../types";

export interface WeeklyPlan {
  id: string;
  orgId: string;
  /** ISO date (YYYY-MM-DD) of the week start (Sunday). */
  weekStart: string;
  status: WeeklyPlanStatus;
  createdBy: string;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewWeeklyPlan {
  orgId: string;
  weekStart: string;
  createdBy: string;
  status?: WeeklyPlanStatus;
}
