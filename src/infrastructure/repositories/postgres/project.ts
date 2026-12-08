import { eq, and, inArray } from "drizzle-orm";
import type { Project, NewProject, ProjectFact, NewProjectFact } from "@/domain/projects/project";
import type { ProjectRepository } from "@/infrastructure/repositories/contracts/project";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { projects, projectFacts } from "@/infrastructure/db/schema";

function rowToProject(row: typeof projects.$inferSelect): Project {
  return {
    id: row.id,
    orgId: row.orgId,
    clientId: row.clientId,
    name: row.name,
    slug: row.slug,
    description: row.description,
    status: row.status as Project["status"],
    createdFromLead: row.createdFromLead,
    primaryOwnerId: row.primaryOwnerId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToProjectFact(row: typeof projectFacts.$inferSelect): ProjectFact {
  return {
    id: row.id,
    orgId: row.orgId,
    projectId: row.projectId,
    factType: row.factType,
    fact: row.fact,
    source: row.source,
    confidence: row.confidence,
    addedBy: row.addedBy,
    createdAt: row.createdAt,
  };
}

export class PostgresProjectRepository implements ProjectRepository {
  private db = getDb();

  async getById(id: string, db?: DbRunner): Promise<Project | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projects).where(eq(projects.id, id)).limit(1);
    return rows[0] ? rowToProject(rows[0]) : null;
  }

  async getByIds(ids: string[], db?: DbRunner): Promise<Map<string, Project>> {
    if (ids.length === 0) return new Map();
    const runner = db ?? this.db;
    const rows = await runner.select().from(projects).where(inArray(projects.id, ids));
    const map = new Map<string, Project>();
    for (const row of rows) {
      map.set(row.id, rowToProject(row));
    }
    return map;
  }

  async getBySlug(orgId: string, slug: string, db?: DbRunner): Promise<Project | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projects)
      .where(and(eq(projects.orgId, orgId), eq(projects.slug, slug)))
      .limit(1);
    return rows[0] ? rowToProject(rows[0]) : null;
  }

  async getByOrgId(orgId: string, db?: DbRunner): Promise<Project[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projects).where(eq(projects.orgId, orgId));
    return rows.map(rowToProject);
  }

  async getByClientId(clientId: string, db?: DbRunner): Promise<Project[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projects).where(eq(projects.clientId, clientId));
    return rows.map(rowToProject);
  }

  async getByOwnerId(ownerId: string, db?: DbRunner): Promise<Project[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projects).where(eq(projects.primaryOwnerId, ownerId));
    return rows.map(rowToProject);
  }

  async create(data: NewProject, db?: DbRunner): Promise<Project> {
    const runner = db ?? this.db;
    const rows = await runner.insert(projects).values({
      orgId: data.orgId,
      clientId: data.clientId,
      name: data.name,
      slug: data.slug,
      description: data.description ?? null,
      status: data.status ?? "active",
      createdFromLead: data.createdFromLead ?? false,
      primaryOwnerId: data.primaryOwnerId ?? null,
    }).returning();
    return rowToProject(rows[0]);
  }

  async updateStatus(id: string, status: Project["status"], db?: DbRunner): Promise<Project> {
    const runner = db ?? this.db;
    const rows = await runner.update(projects)
      .set({ status, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning();
    if (!rows[0]) throw new Error(`Project ${id} not found`);
    return rowToProject(rows[0]);
  }

  async updatePrimaryOwner(id: string, personId: string, db?: DbRunner): Promise<Project> {
    const runner = db ?? this.db;
    const rows = await runner.update(projects)
      .set({ primaryOwnerId: personId, updatedAt: new Date() })
      .where(eq(projects.id, id))
      .returning();
    if (!rows[0]) throw new Error(`Project ${id} not found`);
    return rowToProject(rows[0]);
  }

  async addFact(data: NewProjectFact, db?: DbRunner): Promise<ProjectFact> {
    const runner = db ?? this.db;
    const rows = await runner.insert(projectFacts).values({
      orgId: data.orgId,
      projectId: data.projectId,
      factType: data.factType,
      fact: data.fact,
      source: data.source ?? null,
      confidence: data.confidence ?? 100,
      addedBy: data.addedBy ?? null,
    }).returning();
    return rowToProjectFact(rows[0]);
  }

  async getFacts(projectId: string, db?: DbRunner): Promise<ProjectFact[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(projectFacts).where(eq(projectFacts.projectId, projectId));
    return rows.map(rowToProjectFact);
  }
}
