import type { Person } from "@/domain/organization/organization";
import type { PersonRepository } from "@/infrastructure/repositories/contracts/person";
import type { OrganizationRepository } from "@/infrastructure/repositories/contracts/organization";

export interface AuthContext {
  authUserId: string;
  person: Person;
  organization: { id: string; name: string; timezone: string };
}

export interface AuthContextService {
  getAuthenticatedContext(): Promise<AuthContext | null>;
}

export class MockAuthContextService implements AuthContextService {
  private mockUserId: string;
  private personRepo: PersonRepository;
  private orgRepo: OrganizationRepository;

  constructor(
    personRepo: PersonRepository,
    orgRepo: OrganizationRepository,
    mockUserId: string,
  ) {
    this.personRepo = personRepo;
    this.orgRepo = orgRepo;
    this.mockUserId = mockUserId;
  }

  async getAuthenticatedContext(): Promise<AuthContext | null> {
    const person = await this.personRepo.getById(this.mockUserId);
    if (!person || !person.active) return null;

    if (!person.orgId) return null;

    const org = await this.orgRepo.getById(person.orgId);
    if (!org) return null;

    return {
      authUserId: `mock-${person.id}`,
      person,
      organization: { id: org.id, name: org.name, timezone: org.timezone },
    };
  }
}
