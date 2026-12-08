import type { Project, NewProject, ProjectFact, NewProjectFact } from "@/domain/projects/project";
import type { ProjectRepository } from "@/infrastructure/repositories/contracts/project";
import { seedProjects, seedProjectFacts } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockProjectRepository implements ProjectRepository {
  private projects: Map<string, Project> = new Map();
  private facts: Map<string, ProjectFact> = new Map();

  constructor() {
    for (const p of seedProjects) {
      this.projects.set(p.id, { ...p });
    }
    for (const f of seedProjectFacts) {
      this.facts.set(f.id, { ...f });
    }
  }

  async getById(id: string): Promise<Project | null> {
    return this.projects.get(id) ?? null;
  }

  async getByIds(ids: string[]): Promise<Map<string, Project>> {
    const idSet = new Set(ids);
    const map = new Map<string, Project>();
    for (const p of this.projects.values()) {
      if (idSet.has(p.id)) map.set(p.id, { ...p });
    }
    return map;
  }

  async getBySlug(orgId: string, slug: string): Promise<Project | null> {
    for (const p of this.projects.values()) {
      if (p.orgId === orgId && p.slug === slug) return p;
    }
    return null;
  }

  async getByOrgId(orgId: string): Promise<Project[]> {
    return Array.from(this.projects.values()).filter((p) => p.orgId === orgId);
  }

  async getByClientId(clientId: string): Promise<Project[]> {
    return Array.from(this.projects.values()).filter((p) => p.clientId === clientId);
  }

  async getByOwnerId(ownerId: string): Promise<Project[]> {
    return Array.from(this.projects.values()).filter((p) => p.primaryOwnerId === ownerId);
  }

  async create(data: NewProject): Promise<Project> {
    const project: Project = {
      id: generateId(),
      orgId: data.orgId,
      clientId: data.clientId,
      name: data.name,
      slug: data.slug,
      description: data.description ?? null,
      status: data.status ?? "active",
      createdFromLead: data.createdFromLead ?? false,
      primaryOwnerId: data.primaryOwnerId ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.projects.set(project.id, project);
    return project;
  }

  async updateStatus(id: string, status: Project["status"]): Promise<Project> {
    const project = this.projects.get(id);
    if (!project) throw new Error(`Project ${id} not found`);
    project.status = status;
    project.updatedAt = new Date();
    return project;
  }

  async updatePrimaryOwner(id: string, personId: string): Promise<Project> {
    const project = this.projects.get(id);
    if (!project) throw new Error(`Project ${id} not found`);
    project.primaryOwnerId = personId;
    project.updatedAt = new Date();
    return project;
  }

  async addFact(data: NewProjectFact): Promise<ProjectFact> {
    const fact: ProjectFact = {
      id: generateId(),
      orgId: data.orgId,
      projectId: data.projectId,
      factType: data.factType,
      fact: data.fact,
      source: data.source ?? null,
      confidence: data.confidence ?? 100,
      addedBy: data.addedBy ?? null,
      createdAt: new Date(),
    };
    this.facts.set(fact.id, fact);
    return fact;
  }

  async getFacts(projectId: string): Promise<ProjectFact[]> {
    return Array.from(this.facts.values()).filter((f) => f.projectId === projectId);
  }
}
