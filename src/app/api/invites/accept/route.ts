import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { verifiedSessionIdentity } from "@/lib/auth/verified-session";
import { getAuthDb } from "@/infrastructure/db";
import { organizationInvites, people, teams, teamMembers, activityEvents } from "@/infrastructure/db/schema";
export async function POST(request: Request) {
  const identity = await verifiedSessionIdentity((await cookies()).get("kept_session")?.value);
  if (!identity) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { token } = z.object({ token: z.string().min(32).max(256) }).parse(await request.json());
    const { getEnv } = await import("@/lib/env");
    if (getEnv().APP_DATA_MODE === "mock") {
      const { getContainer } = await import("@/config/container");
      const { mockBillingStore } = await import("@/infrastructure/billing");
      const repos = getContainer().repositories;
      const invite = await repos.invites.getByTokenHash(createHash("sha256").update(token).digest("hex"));
      if (!invite) throw new Error("Invalid invite");
      await mockBillingStore.locked(invite.orgId, async () => {
        if (invite.acceptedAt || invite.revokedAt || invite.expiresAt <= new Date()) throw new Error("Invite is no longer available");
        const person = await repos.people.getById(identity.id);
        if (!person?.active || person.orgId !== invite.orgId || person.email.toLowerCase() !== invite.email.toLowerCase()) throw new Error("Invite identity mismatch");
        await repos.people.update(person.id, { role: invite.role as typeof person.role });
        await repos.invites.markAccepted(invite.id);
      });
      return NextResponse.json({ success: true });
    }
    const db = getAuthDb();
    const hash = createHash("sha256").update(token).digest("hex");
    const [lookup] = await db.select().from(organizationInvites).where(eq(organizationInvites.tokenHash, hash));
    if (!lookup) return NextResponse.json({ error: "Invalid invite" }, { status: 404 });
    await db.transaction(async tx => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${lookup.orgId},0))`);
      const [invite] = await tx.select().from(organizationInvites).where(eq(organizationInvites.id, lookup.id)).for("update");
      if (!invite || invite.acceptedAt || invite.revokedAt || invite.expiresAt <= new Date()) throw new Error("Invite is no longer available");
      const [person] = await tx.select().from(people).where(eq(people.authUserId, identity.id)).for("update");
      if (!person || !person.active || person.email.toLowerCase() !== invite.email.toLowerCase() || identity.email.toLowerCase() !== invite.email.toLowerCase()) throw new Error("Invite identity mismatch");
      if (person.orgId && person.orgId !== invite.orgId) throw new Error("You already belong to another organization");
      if (invite.teamId && !(await tx.select().from(teams).where(and(eq(teams.id, invite.teamId), eq(teams.orgId, invite.orgId))))[0]) throw new Error("Invalid invitation team");
      await tx.update(organizationInvites).set({ acceptedAt: new Date() }).where(eq(organizationInvites.id, invite.id));
      await tx.update(people).set({ orgId: invite.orgId, role: invite.role as typeof people.$inferInsert.role }).where(eq(people.id, person.id));
      if (invite.teamId) await tx.insert(teamMembers).values({ personId: person.id, teamId: invite.teamId }).onConflictDoNothing();
      await tx.insert(activityEvents).values({ orgId: invite.orgId, actorId: person.id, eventType: "INVITE_ACCEPTED", payload: { inviteId: invite.id } });
    });
    return NextResponse.json({ success: true });
  } catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invitation failed" }, { status: 409 }); }
}
