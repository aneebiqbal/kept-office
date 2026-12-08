import type { ProjectAssignment, NewProjectAssignment } from "@/domain/projects/project-assignment";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface ProjectAssignmentRepository {
  getByProject(projectId: string, db?: DbRunner): Promise<ProjectAssignment[]>;
  getByPerson(personId: string, db?: DbRunner): Promise<ProjectAssignment[]>;
  upsert(data: NewProjectAssignment, db?: DbRunner): Promise<ProjectAssignment>;
  remove(projectId: string, personId: string, db?: DbRunner): Promise<void>;
}
