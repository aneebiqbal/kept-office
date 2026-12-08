import { eq, sql } from "drizzle-orm";
import { getAuthDb } from "@/infrastructure/db";
import { people } from "@/infrastructure/db/schema";
/** Called only with identities returned or verified by the authentication provider. */
export async function provisionPerson(identity: {
  id: string;
  email: string;
  name?: string;
}) {
  return getAuthDb().transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`auth:${identity.id}`},0))`,
    );
    const [existing] = await tx
      .select()
      .from(people)
      .where(eq(people.authUserId, identity.id))
      .limit(1);
    if (existing) return existing;
    const [created] = await tx
      .insert(people)
      .values({
        authUserId: identity.id,
        email: identity.email.trim().toLowerCase(),
        name: identity.name || identity.email,
        role: "developer",
        orgId: null,
      })
      .onConflictDoNothing()
      .returning();
    if (!created)
      throw new Error(
        "This email is linked to another account. Contact your workspace owner.",
      );
    return created;
  });
}
