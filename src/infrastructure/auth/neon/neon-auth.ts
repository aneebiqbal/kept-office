import type { Person } from "@/domain/organization/organization";
import type {
  AuthContext,
  AuthContextService,
} from "@/infrastructure/auth/context";
import type { PersonRepository } from "@/infrastructure/repositories/contracts/person";
import type { OrganizationRepository } from "@/infrastructure/repositories/contracts/organization";
import { runInTransaction } from "@/infrastructure/db/transaction";
import { getAuthDb } from "@/infrastructure/db";
import { verifiedSessionIdentity } from "@/lib/auth/verified-session";
import { sql } from "drizzle-orm";

const SESSION_COOKIE_NAME = "kept_session";

export interface NeonAuthAdapterConfig {
  personRepo: PersonRepository;
  orgRepo: OrganizationRepository;
  getCookie: () => string | null;
}

export class NeonAuthContextService implements AuthContextService {
  private personRepo: PersonRepository;
  private orgRepo: OrganizationRepository;
  private getCookie: () => string | null;

  constructor(config: NeonAuthAdapterConfig) {
    this.personRepo = config.personRepo;
    this.orgRepo = config.orgRepo;
    this.getCookie = config.getCookie;
  }

  async getAuthenticatedContext(): Promise<AuthContext | null> {
    const session = await verifiedSessionIdentity(this.getCookie());
    if (!session) return null;

    try {
      // Use security-definer function to bypass RLS
      const db = getAuthDb();
      const rows = await db.execute(
        sql`SELECT * FROM get_auth_user(${session.id})`,
      );
      const raw = rows[0] as Record<string, unknown> | undefined;

      if (!raw || !raw.person_active || !raw.org_id) return null;

      const person: Person = {
        id: raw.person_id as string,
        orgId: raw.org_id as string,
        authUserId: session.id,
        name: raw.person_name as string,
        email: raw.person_email as string,
        role: raw.person_role as Person["role"],
        avatarUrl: null,
        communicationProfile: {},
        active: raw.person_active as boolean,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      return {
        authUserId: session.id,
        person,
        organization: {
          id: raw.org_id as string,
          name: raw.org_name as string,
          timezone: raw.org_timezone as string,
        },
      };
    } catch (err) {
      console.error(
        "NeonAuth error:",
        err instanceof Error ? err.message : String(err),
      );
      return null;
    }
  }

  async getOrgId(): Promise<string> {
    const context = await this.getAuthenticatedContext();
    if (!context) throw new Error("Not authenticated");
    return context.organization.id;
  }

  async createPersonForAuthUser(
    authUserId: string,
    email: string,
    name: string,
    orgId: string,
  ): Promise<Person> {
    return runInTransaction(async (tx) => {
      const existing = await this.personRepo.getByAuthId(authUserId, tx);
      if (existing) return existing;

      return this.personRepo.create(
        {
          orgId,
          authUserId,
          name: name || email,
          email,
          role: "developer",
        },
        tx,
      );
    });
  }
}

export { SESSION_COOKIE_NAME };
