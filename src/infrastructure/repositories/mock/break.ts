import type { BreakSession, NewBreakSession } from "@/domain/breaks/break-session";
import type { BreakSessionRepository } from "@/infrastructure/repositories/contracts/break";
import { generateId } from "@/lib/utils";

export class MockBreakSessionRepository implements BreakSessionRepository {
  private breaks: Map<string, BreakSession> = new Map();

  async getById(id: string): Promise<BreakSession | null> {
    return this.breaks.get(id) ?? null;
  }

  async getActiveByPerson(personId: string): Promise<BreakSession | null> {
    for (const b of this.breaks.values()) {
      if (b.personId === personId && !b.endedAt) return { ...b };
    }
    return null;
  }

  async getByPerson(personId: string): Promise<BreakSession[]> {
    return Array.from(this.breaks.values())
      .filter((b) => b.personId === personId)
      .map((b) => ({ ...b }));
  }

  async getActiveByOrg(orgId: string): Promise<BreakSession[]> {
    return Array.from(this.breaks.values())
      .filter((b) => b.orgId === orgId && !b.endedAt)
      .map((b) => ({ ...b }));
  }

  async create(data: NewBreakSession): Promise<BreakSession> {
    const breakSession: BreakSession = {
      id: generateId(),
      orgId: data.orgId,
      personId: data.personId,
      startedAt: data.startedAt,
      endedAt: null,
      createdAt: new Date(),
    };
    this.breaks.set(breakSession.id, breakSession);
    return { ...breakSession };
  }

  async endBreak(id: string): Promise<BreakSession> {
    const breakSession = this.breaks.get(id);
    if (!breakSession) throw new Error(`Break session ${id} not found`);
    breakSession.endedAt = new Date();
    return { ...breakSession };
  }
}
