import type { Person, NewPerson } from "@/domain/organization/organization";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface PersonRepository {
  getById(id: string, db?: DbRunner): Promise<Person | null>;
  getByIds(ids: string[], db?: DbRunner): Promise<Map<string, Person>>;
  getByEmail(email: string, db?: DbRunner): Promise<Person | null>;
  getByOrgId(orgId: string, db?: DbRunner): Promise<Person[]>;
  getByAuthId(authUserId: string, db?: DbRunner): Promise<Person | null>;
  create(data: NewPerson, db?: DbRunner): Promise<Person>;
  update(id: string, data: Partial<Pick<Person, "orgId" | "role" | "name" | "active" | "authUserId" | "avatarUrl">>, db?: DbRunner): Promise<Person>;
}
