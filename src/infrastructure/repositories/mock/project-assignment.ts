import type { ProjectAssignment, NewProjectAssignment } from "@/domain/projects/project-assignment";
import type { ProjectAssignmentRepository } from "@/infrastructure/repositories/contracts/project-assignment";
import { seedProjectAssignments } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockProjectAssignmentRepository implements ProjectAssignmentRepository {
  private assignments: Map<string, ProjectAssignment> = new Map();

  constructor() {
    for (const a of seedProjectAssignments) {
      this.assignments.set(a.id, { ...a });
    }
  }

  async getByProject(projectId: string): Promise<ProjectAssignment[]> {
    return Array.from(this.assignments.values()).filter((a) => a.projectId === projectId);
  }

  async getByPerson(personId: string): Promise<ProjectAssignment[]> {
    return Array.from(this.assignments.values()).filter((a) => a.personId === personId);
  }

  async upsert(data: NewProjectAssignment): Promise<ProjectAssignment> {
    const existing = Array.from(this.assignments.values()).find(
      (a) => a.projectId === data.projectId && a.personId === data.personId,
    );
    if (existing) {
      existing.role = data.role;
      existing.assignedBy = data.assignedBy ?? null;
      return existing;
    }
    const assignment: ProjectAssignment = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId,
      personId: data.personId,
      role: data.role,
      assignedBy: data.assignedBy ?? null,
      createdAt: new Date(),
    };
    this.assignments.set(assignment.id, assignment);
    return assignment;
  }

  async remove(projectId: string, personId: string): Promise<void> {
    for (const [id, a] of this.assignments.entries()) {
      if (a.projectId === projectId && a.personId === personId) {
        this.assignments.delete(id);
      }
    }
  }
}
