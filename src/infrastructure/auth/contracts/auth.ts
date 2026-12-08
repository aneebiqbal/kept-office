import type { Person } from "@/domain/organization/organization";

export interface AuthService {
  getCurrentUser(): Promise<Person | null>;
  getOrgId(): Promise<string>;
}
