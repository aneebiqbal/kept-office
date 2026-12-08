export interface WorkSession {
  id: string;
  orgId: string;
  personId: string;
  workDate: string;
  checkedInAt: Date;
  dayClosedAt: Date | null;
  checkedOutAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewWorkSession {
  orgId: string;
  personId: string;
  workDate: string;
  checkedInAt: Date;
}

export type WorkSessionState =
  | "not_started"
  | "checked_in"
  | "day_open"
  | "day_closed"
  | "checked_out";

export interface WorkSessionRepository {
  getById(id: string): Promise<WorkSession | null>;
  getByPersonAndDate(personId: string, workDate: string): Promise<WorkSession | null>;
  getByPersonAndDateRange(personId: string, startDate: string, endDate: string): Promise<WorkSession[]>;
  getByOrgAndDate(orgId: string, workDate: string): Promise<WorkSession[]>;
  getUnclosedByPerson(personId: string, beforeDate: string): Promise<WorkSession[]>;
  create(data: NewWorkSession): Promise<WorkSession>;
  markDayClosed(id: string, at: Date): Promise<WorkSession>;
  markCheckedOut(id: string, at: Date): Promise<WorkSession>;
  markResolved(id: string, at: Date, note?: string | null): Promise<WorkSession>;
}
