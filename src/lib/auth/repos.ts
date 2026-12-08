import { cookies } from "next/headers";
import { getContainer } from "@/config/container";
import { withOrgContext } from "@/infrastructure/db/session";
import { getAuthUserFromSession } from "@/lib/auth/session";

export interface AuthedRepoResult {
  repositories: ReturnType<typeof getContainer>["repositories"];
  orgId: string;
  authUser: NonNullable<Awaited<ReturnType<typeof getAuthUserFromSession>>>;
}

/**
 * Get repositories with org context set for RLS.
 * @deprecated Use `withAuthedRepos` instead, which correctly preserves the org context.
 */
export async function getAuthedRepos(): Promise<AuthedRepoResult | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  const { repositories } = getContainer(() => sessionCookie ?? null);

  return { repositories, orgId: authUser.organization.id, authUser };
}

/**
 * Execute `fn` with authenticated repositories and the correct org context.
 *
 * This is the correct way to access repositories with RLS. The org context
 * is preserved across all `await` boundaries within `fn`.
 */
export async function withAuthedRepos<T>(fn: (repos: AuthedRepoResult) => Promise<T>): Promise<T | null> {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  const { repositories } = getContainer(() => sessionCookie ?? null);

  return withOrgContext(authUser.organization.id, () => fn({ repositories, orgId: authUser.organization.id, authUser }));
}
