import type { Project, NewProject, ProjectFact, NewProjectFact } from "@/domain/projects/project";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface ProjectRepository {
  getById(id: string, db?: DbRunner): Promise<Project | null>;
  getByIds(ids: string[], db?: DbRunner): Promise<Map<string, Project>>;
  getBySlug(orgId: string, slug: string, db?: DbRunner): Promise<Project | null>;
  getByOrgId(orgId: string, db?: DbRunner): Promise<Project[]>;
  getByClientId(clientId: string, db?: DbRunner): Promise<Project[]>;
  getByOwnerId(ownerId: string, db?: DbRunner): Promise<Project[]>;
  create(data: NewProject, db?: DbRunner): Promise<Project>;
  updateStatus(id: string, status: Project["status"], db?: DbRunner): Promise<Project>;
  updatePrimaryOwner(id: string, personId: string, db?: DbRunner): Promise<Project>;
  addFact(data: NewProjectFact, db?: DbRunner): Promise<ProjectFact>;
  getFacts(projectId: string, db?: DbRunner): Promise<ProjectFact[]>;
}
