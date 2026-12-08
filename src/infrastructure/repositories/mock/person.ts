import type { Person, NewPerson } from "@/domain/organization/organization";
import type { PersonRepository } from "@/infrastructure/repositories/contracts/person";
import { seedPeople } from "@/mocks/fixtures/seed-data";
import { EXTRA_MOCK_PERSONAS } from "@/mocks/auth-personas";
import { generateId } from "@/lib/utils";

export class MockPersonRepository implements PersonRepository {
  private people: Map<string, Person> = new Map();

  constructor() {
    for (const p of seedPeople) {
      this.people.set(p.id, { ...p });
    }
    for (const persona of EXTRA_MOCK_PERSONAS) {
      this.people.set(persona.id, {
        ...seedPeople[0],
        ...persona,
        orgId: "unassigned" in persona ? null : seedPeople[0].orgId,
        authUserId: null,
      });
    }
  }

  async getById(id: string): Promise<Person | null> {
    return this.people.get(id) ?? null;
  }

  async getByIds(ids: string[]): Promise<Map<string, Person>> {
    const idSet = new Set(ids);
    const map = new Map<string, Person>();
    for (const p of this.people.values()) {
      if (idSet.has(p.id)) map.set(p.id, { ...p });
    }
    return map;
  }

  async getByEmail(email: string): Promise<Person | null> {
    for (const p of this.people.values()) {
      if (p.email === email) return p;
    }
    return null;
  }

  async getByOrgId(orgId: string): Promise<Person[]> {
    return Array.from(this.people.values()).filter((p) => p.orgId === orgId);
  }

  async getByAuthId(authUserId: string): Promise<Person | null> {
    for (const p of this.people.values()) {
      if (p.authUserId === authUserId) return p;
    }
    return null;
  }

  async create(data: NewPerson): Promise<Person> {
    if (!data.orgId) return this.createUnchecked(data);
    const { mockBillingStore } = await import("@/infrastructure/billing");
    const { assertCapacity } = await import("@/domain/billing/billing");
    return mockBillingStore.locked(data.orgId, async (u) => {
      const usage = await u.usage();
      assertCapacity(u.record.state, usage.members + usage.reserved);
      return this.createUnchecked(data);
    });
  }
  private async createUnchecked(data: NewPerson): Promise<Person> {
    const person: Person = {
      id: generateId(),
      orgId: data.orgId,
      authUserId: data.authUserId ?? null,
      name: data.name,
      email: data.email,
      role: data.role,
      avatarUrl: data.avatarUrl ?? null,
      communicationProfile: data.communicationProfile ?? {},
      active: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.people.set(person.id, person);
    return person;
  }

  async update(
    id: string,
    data: Partial<
      Pick<Person, "orgId" | "role" | "name" | "active" | "authUserId" | "avatarUrl">
    >,
  ): Promise<Person> {
    const person = this.people.get(id);
    if (!person) throw new Error(`Person ${id} not found`);
    if (data.active === true && !person.active && person.orgId) {
      const { mockBillingStore } = await import("@/infrastructure/billing");
      const { assertCapacity } = await import("@/domain/billing/billing");
      return mockBillingStore.locked(person.orgId, async (u) => {
        const usage = await u.usage();
        assertCapacity(u.record.state, usage.members + usage.reserved);
        Object.assign(person, data, { updatedAt: new Date() });
        return person;
      });
    }
    Object.assign(person, data, { updatedAt: new Date() });
    return person;
  }
}
