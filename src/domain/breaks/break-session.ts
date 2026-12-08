export interface BreakSession {
  id: string;
  orgId: string;
  personId: string;
  startedAt: Date;
  endedAt: Date | null;
  createdAt: Date;
}

export interface NewBreakSession {
  orgId: string;
  personId: string;
  startedAt: Date;
}
