import { eq, and } from "drizzle-orm";
import type { ProjectAssignment } from "@/domain/projects/project-assignment";
import type { ProjectAssignmentRepository } from "@/infrastructure/repositories/contracts/project-assignment";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { projectAssignments } from "@/infrastructure/db/schema";

function rowToAssignment(row: typeof projectAssignments.$inferSelect): ProjectAssignment {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    personId: row.personId,
    role: row.role as ProjectAssignment["role"],
    assignedBy: row.assignedBy ?? null,
    createdAt: row.createdAt,
  };
}

export class PostgresProjectAssignmentRepository implements ProjectAssignmentRepository {
  private db = getDb();

  async getByProject(projectId: string, db?: DbRunner): Promise<ProjectAssignment[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projectAssignments)
      .where(eq(projectAssignments.projectId, projectId));
    return rows.map(rowToAssignment);
  }

  async getByPerson(personId: string, db?: DbRunner): Promise<ProjectAssignment[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projectAssignments)
      .where(eq(projectAssignments.personId, personId));
    return rows.map(rowToAssignment);
  }

  async upsert(data: Parameters<ProjectAssignmentRepository["upsert"]>[0], db?: DbRunner): Promise<ProjectAssignment> {
    const runner = db ?? this.db;
    const rows = await runner.insert(projectAssignments).values({
      orgId: data.orgId,
      projectId: data.projectId,
      personId: data.personId,
      role: data.role,
      assignedBy: data.assignedBy,
    })
      .onConflictDoUpdate({
        target: [projectAssignments.projectId, projectAssignments.personId],
        set: { role: data.role, assignedBy: data.assignedBy },
      })
      .returning();
    return rowToAssignment(rows[0]);
  }

  async remove(projectId: string, personId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.delete(projectAssignments)
      .where(and(
        eq(projectAssignments.projectId, projectId),
        eq(projectAssignments.personId, personId),
      ));
  }
}
