import type { WorkSession, NewWorkSession, WorkSessionRepository } from "@/infrastructure/repositories/contracts/work-session";
import { generateId } from "@/lib/utils";

export class MockWorkSessionRepository implements WorkSessionRepository {
  private sessions: Map<string, WorkSession> = new Map();

  async getById(id: string): Promise<WorkSession | null> {
    const s = this.sessions.get(id);
    return s ? { ...s } : null;
  }

  async getByPersonAndDate(personId: string, workDate: string): Promise<WorkSession | null> {
    for (const s of this.sessions.values()) {
      if (s.personId === personId && s.workDate === workDate) return { ...s };
    }
    return null;
  }

  async getByPersonAndDateRange(personId: string, startDate: string, endDate: string): Promise<WorkSession[]> {
    return Array.from(this.sessions.values())
      .filter((s) => s.personId === personId && s.workDate >= startDate && s.workDate <= endDate)
      .sort((a, b) => b.workDate.localeCompare(a.workDate))
      .map((s) => ({ ...s }));
  }

  async getByOrgAndDate(orgId: string, workDate: string): Promise<WorkSession[]> {
    return Array.from(this.sessions.values())
      .filter((s) => s.orgId === orgId && s.workDate === workDate)
      .map((s) => ({ ...s }));
  }

  async getUnclosedByPerson(personId: string, beforeDate: string): Promise<WorkSession[]> {
    return Array.from(this.sessions.values())
      .filter((s) => s.personId === personId && s.workDate < beforeDate && !s.checkedOutAt)
      .sort((a, b) => b.workDate.localeCompare(a.workDate))
      .map((s) => ({ ...s }));
  }

  async create(data: NewWorkSession): Promise<WorkSession> {
    const session: WorkSession = {
      id: generateId(),
      orgId: data.orgId,
      personId: data.personId,
      workDate: data.workDate,
      checkedInAt: data.checkedInAt,
      dayClosedAt: null,
      checkedOutAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.sessions.set(session.id, session);
    return { ...session };
  }

  async markDayClosed(id: string, at: Date): Promise<WorkSession> {
    const s = this.sessions.get(id);
    if (!s) throw new Error("Session not found");
    s.dayClosedAt = at;
    s.updatedAt = new Date();
    return { ...s };
  }

  async markCheckedOut(id: string, at: Date): Promise<WorkSession> {
    const s = this.sessions.get(id);
    if (!s) throw new Error("Session not found");
    s.checkedOutAt = at;
    s.updatedAt = new Date();
    return { ...s };
  }

  async markResolved(id: string, at: Date, _note?: string | null): Promise<WorkSession> {
    const s = this.sessions.get(id);
    if (!s) throw new Error("Session not found");
    s.dayClosedAt = at;
    s.checkedOutAt = at;
    s.updatedAt = new Date();
    return { ...s };
  }
}
