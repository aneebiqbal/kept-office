import type {
  NewOrganizationAiProvider,
  OrganizationAiProvider,
  OrganizationAiProviderUpdate,
  OrganizationAiRouting,
  OrganizationAiRoutingInput,
} from "@/domain/organization/organization-ai";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface OrganizationAiRepository {
  createProvider(data: NewOrganizationAiProvider, db?: DbRunner): Promise<OrganizationAiProvider>;
  listProvidersByOrg(orgId: string, db?: DbRunner): Promise<OrganizationAiProvider[]>;
  getProviderById(id: string, db?: DbRunner): Promise<OrganizationAiProvider | null>;
  updateProvider(
    id: string,
    data: OrganizationAiProviderUpdate,
    db?: DbRunner,
  ): Promise<OrganizationAiProvider>;
  /** Throws when the provider is still referenced by organisation routing. */
  deleteProvider(id: string, db?: DbRunner): Promise<void>;

  getRouting(orgId: string, db?: DbRunner): Promise<OrganizationAiRouting | null>;
  upsertRouting(data: OrganizationAiRoutingInput, db?: DbRunner): Promise<OrganizationAiRouting>;
}
