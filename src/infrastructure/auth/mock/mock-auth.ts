import type { Person } from "@/domain/organization/organization";
import type { AuthService } from "@/infrastructure/auth/contracts/auth";
import {
  SEED_ORG_ID,
  SEED_PERSON_ANEEB,
} from "@/mocks/seeds/seed-ids";

const USER_KEY_STORAGE = "kept_dev_user";

export class MockAuthService implements AuthService {
  private personRepo: { getById(id: string): Promise<Person | null> };

  constructor(personRepo: { getById(id: string): Promise<Person | null> }) {
    this.personRepo = personRepo;
  }

  async getCurrentUser(): Promise<Person | null> {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem(USER_KEY_STORAGE);
      if (stored) {
        return this.personRepo.getById(stored);
      }
    }
    return this.personRepo.getById(SEED_PERSON_ANEEB);
  }

  async getOrgId(): Promise<string> {
    return SEED_ORG_ID;
  }

  static setUser(userId: string): void {
    if (typeof window !== "undefined") {
      localStorage.setItem(USER_KEY_STORAGE, userId);
    }
  }
}
