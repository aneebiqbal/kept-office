import type { OrganizationInvite, NewOrganizationInvite } from "@/domain/invites/invite";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface OrganizationInviteRepository {
  getById(id: string, db?: DbRunner): Promise<OrganizationInvite | null>;
  getByTokenHash(tokenHash: string, db?: DbRunner): Promise<OrganizationInvite | null>;
  getByOrgId(orgId: string, db?: DbRunner): Promise<OrganizationInvite[]>;
  getPendingByEmail(email: string, db?: DbRunner): Promise<OrganizationInvite[]>;
  create(data: NewOrganizationInvite, db?: DbRunner): Promise<OrganizationInvite>;
  markAccepted(id: string, db?: DbRunner): Promise<OrganizationInvite>;
  markRevoked(id: string, db?: DbRunner): Promise<OrganizationInvite>;
}
