import type { ProjectStatus } from "../types";

export interface Project {
  id: string;
  orgId: string;
  clientId: string;
  name: string;
  slug: string;
  description: string | null;
  status: ProjectStatus;
  createdFromLead: boolean;
  primaryOwnerId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewProject {
  orgId: string;
  clientId: string;
  name: string;
  slug: string;
  description?: string | null;
  status?: ProjectStatus;
  createdFromLead?: boolean;
  primaryOwnerId?: string | null;
}

export interface ProjectFact {
  id: string;
  orgId: string;
  projectId: string;
  factType: string;
  fact: string;
  source: string | null;
  confidence: number;
  addedBy: string | null;
  createdAt: Date;
}

export interface NewProjectFact {
  orgId: string;
  projectId: string;
  factType: string;
  fact: string;
  source?: string | null;
  confidence?: number;
  addedBy?: string | null;
}
