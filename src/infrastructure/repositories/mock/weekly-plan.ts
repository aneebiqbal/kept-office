import type { WeeklyPlan } from "@/domain/plans/weekly-plan";
import type { WeeklyPlanRepository } from "@/infrastructure/repositories/contracts/weekly-plan";
import { seedWeeklyPlans } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockWeeklyPlanRepository implements WeeklyPlanRepository {
  private plans: Map<string, WeeklyPlan> = new Map();

  constructor() {
    for (const p of seedWeeklyPlans) {
      this.plans.set(p.id, { ...p });
    }
  }

  async getByOrgAndWeek(orgId: string, weekStart: string): Promise<WeeklyPlan | null> {
    for (const p of this.plans.values()) {
      if (p.orgId === orgId && p.weekStart === weekStart) return p;
    }
    return null;
  }

  async getByOrgId(orgId: string): Promise<WeeklyPlan[]> {
    return Array.from(this.plans.values())
      .filter((p) => p.orgId === orgId)
      .sort((a, b) => b.weekStart.localeCompare(a.weekStart));
  }

  async getOrCreate(orgId: string, weekStart: string, createdBy: string): Promise<WeeklyPlan> {
    const existing = await this.getByOrgAndWeek(orgId, weekStart);
    if (existing) return existing;
    const plan: WeeklyPlan = {
      id: generateId(),
      orgId,
      weekStart,
      status: "draft",
      createdBy,
      publishedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.plans.set(plan.id, plan);
    return plan;
  }

  async publish(id: string): Promise<WeeklyPlan> {
    const plan = this.plans.get(id);
    if (!plan) throw new Error(`Weekly plan ${id} not found`);
    plan.status = "published";
    plan.publishedAt = new Date();
    plan.updatedAt = new Date();
    return plan;
  }
}
