import type { Organization, NewOrganization } from "@/domain/organization/organization";
import type { OrganizationRepository } from "@/infrastructure/repositories/contracts/organization";
import { seedOrganization } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockOrganizationRepository implements OrganizationRepository {
  private orgs: Map<string, Organization> = new Map();

  constructor() {
    this.orgs.set(seedOrganization.id, { ...seedOrganization });
  }

  async getById(id: string): Promise<Organization | null> {
    return this.orgs.get(id) ?? null;
  }

  async getBySlug(slug: string): Promise<Organization | null> {
    for (const org of this.orgs.values()) {
      if (org.slug === slug) return org;
    }
    return null;
  }

  async getDefault(orgId: string): Promise<Organization | null> {
    return this.orgs.get(orgId) ?? null;
  }

  async create(data: NewOrganization): Promise<Organization> {
    const org: Organization = {
      id: generateId(),
      name: data.name,
      slug: data.slug,
      timezone: data.timezone,
      trialStartedAt: data.trialStartedAt ?? null,
      trialEndsAt: data.trialEndsAt ?? null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.orgs.set(org.id, org);
    return org;
  }

  async listOrganisationIds(): Promise<string[]> {
    return [...this.orgs.keys()];
  }
}
