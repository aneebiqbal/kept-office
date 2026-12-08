import type { Organization, NewOrganization } from "@/domain/organization/organization";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface OrganizationRepository {
  getById(id: string, db?: DbRunner): Promise<Organization | null>;
  getBySlug(slug: string, db?: DbRunner): Promise<Organization | null>;
  getDefault(orgId: string, db?: DbRunner): Promise<Organization | null>;
  create(data: NewOrganization, db?: DbRunner): Promise<Organization>;
  /** Owner-connection id listing for server-side schedulers. RLS-bypassed. */
  listOrganisationIds(): Promise<string[]>;
}
