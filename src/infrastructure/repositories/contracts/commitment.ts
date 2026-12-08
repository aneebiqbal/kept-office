import type { Commitment, NewCommitment } from "@/domain/commitments/commitment";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface CommitmentRepository {
  getById(id: string, db?: DbRunner): Promise<Commitment | null>;
  getByProjectId(projectId: string, db?: DbRunner): Promise<Commitment[]>;
  getByOwnerId(ownerId: string, db?: DbRunner): Promise<Commitment[]>;
  getOpenByProject(projectId: string, db?: DbRunner): Promise<Commitment[]>;
  getOpenByProjectIds(projectIds: string[], db?: DbRunner): Promise<Map<string, Commitment[]>>;
  getOpenByOrg(orgId: string, db?: DbRunner): Promise<Commitment[]>;
  create(data: NewCommitment, db?: DbRunner): Promise<Commitment>;
  updateStatus(id: string, status: Commitment["status"], db?: DbRunner): Promise<Commitment>;
}
