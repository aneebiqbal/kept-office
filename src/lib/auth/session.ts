import { getAuthDb } from "@/infrastructure/db";
import { sql, eq } from "drizzle-orm";
import { getEnv } from "@/lib/env";
import { organizations, people } from "@/infrastructure/db/schema";
import { verifiedSessionIdentity } from "./verified-session";
import { verifyMockSession } from "./mock-session";

const SESSION_COOKIE_NAME = "kept_session";

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

export interface AuthUser {
  authUserId: string;
  person: {
    id: string;
    orgId: string;
    authUserId: string | null;
    name: string;
    email: string;
    role: string;
    active: boolean;
  };
  organization: {
    id: string;
    name: string;
    timezone: string;
    trialStartedAt: Date | string | null;
    trialEndsAt: Date | string | null;
  };
}

/**
 * Mock sessions are signed; only a cookie issued by the mock sign-in route
 * verifies. Verified Neon sessions are not decoded here (see
 * `verifiedSessionIdentity`).
 */
export function decodeSessionCookie(cookieValue: string | null | undefined): SessionUser | null {
  return verifyMockSession(cookieValue);
}

export async function getAuthUserFromSession(cookieValue: string | null | undefined): Promise<AuthUser | null> {
  const sessionUser = await verifiedSessionIdentity(cookieValue);
  if (sessionUser && getEnv().APP_DATA_MODE === "mock") {
    const { getContainer } = await import("@/config/container");
    const repos = getContainer().repositories;
    const person = await repos.people.getById(sessionUser.id);
    const org = person?.orgId ? await repos.organizations.getById(person.orgId) : null;
    if (!person?.active || !org) return null;
    return { authUserId: sessionUser.id, person: { ...person, orgId: org.id }, organization: { ...org, trialStartedAt: null, trialEndsAt: null } };
  }
  if (!sessionUser) return null;

  const db = getAuthDb();

  // Mock provider + Postgres data: the cookie is signed (see mock-session.ts)
  // and carries the seeded persona id. Resolve it on the owner connection
  // because no organisation context exists before authentication.
  if (getEnv().AUTH_PROVIDER === "mock") {
    const [person] = await db
      .select()
      .from(people)
      .where(eq(people.id, sessionUser.id))
      .limit(1);
    if (!person?.active || !person.orgId) return null;
    const [org] = await db
      .select()
      .from(organizations)
      .where(eq(organizations.id, person.orgId))
      .limit(1);
    if (!org) return null;
    return {
      authUserId: sessionUser.id,
      person: {
        id: person.id,
        orgId: org.id,
        authUserId: person.authUserId,
        name: person.name,
        email: person.email,
        role: person.role,
        active: person.active,
      },
      organization: {
        id: org.id,
        name: org.name,
        timezone: org.timezone,
        trialStartedAt: org.trialStartedAt,
        trialEndsAt: org.trialEndsAt,
      },
    };
  }

  // Verified Neon identity: resolve by the provider's auth user id only.
  // Use security-definer function to bypass RLS
  const result = await db.execute(
    sql`SELECT * FROM get_auth_user(${sessionUser.id})`
  );
  const row = result[0];

  if (!row || !row.person_active || !row.org_id) return null;

  const r = row as Record<string, unknown>;

  return {
    authUserId: sessionUser.id,
    person: {
      id: r.person_id as string,
      orgId: r.org_id as string,
      authUserId: sessionUser.id,
      name: r.person_name as string,
      email: r.person_email as string,
      role: r.person_role as string,
      active: r.person_active as boolean,
    },
    organization: {
      id: r.org_id as string,
      name: r.org_name as string,
      timezone: r.org_timezone as string,
      trialStartedAt: (r as Record<string, unknown>).trial_started_at as Date | null,
      trialEndsAt: (r as Record<string, unknown>).trial_ends_at as Date | null,
    },
  };
}

export { SESSION_COOKIE_NAME };
