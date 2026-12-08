import type { ProjectAssignmentRole } from "../types";

export interface ProjectAssignment {
  id: string;
  orgId: string;
  projectId: string;
  personId: string;
  role: ProjectAssignmentRole;
  assignedBy: string | null;
  createdAt: Date;
}

export interface NewProjectAssignment {
  orgId: string;
  projectId: string;
  personId: string;
  role: ProjectAssignmentRole;
  assignedBy?: string | null;
}
