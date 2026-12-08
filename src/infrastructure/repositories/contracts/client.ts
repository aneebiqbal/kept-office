import type {
  Client,
  NewClient,
  ClientCommunicationProfilePatch,
} from "@/domain/clients/client";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface ClientRepository {
  getById(id: string, db?: DbRunner): Promise<Client | null>;
  getByIds(ids: string[], db?: DbRunner): Promise<Map<string, Client>>;
  getByOrgId(orgId: string, db?: DbRunner): Promise<Client[]>;
  getByProjectId(projectId: string, db?: DbRunner): Promise<Client | null>;
  create(data: NewClient, db?: DbRunner): Promise<Client>;
  update(
    id: string,
    data: ClientCommunicationProfilePatch,
    db?: DbRunner,
  ): Promise<Client>;
}
