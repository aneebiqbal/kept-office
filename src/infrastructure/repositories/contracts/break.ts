import type { BreakSession, NewBreakSession } from "@/domain/breaks/break-session";

export interface BreakSessionRepository {
  getById(id: string): Promise<BreakSession | null>;
  getActiveByPerson(personId: string): Promise<BreakSession | null>;
  getByPerson(personId: string): Promise<BreakSession[]>;
  getActiveByOrg(orgId: string): Promise<BreakSession[]>;
  create(data: NewBreakSession): Promise<BreakSession>;
  endBreak(id: string): Promise<BreakSession>;
}
