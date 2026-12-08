import { NextResponse } from "next/server";
import { z } from "zod";
import { cookies } from "next/headers";
import { sql } from "drizzle-orm";
import { SITE_URL } from "@/lib/site-url";
import { can } from "@/application/authorization";
import { getAuthDb } from "@/infrastructure/db";
import { NeonInviteError } from "@/domain/invites/neon";
import { NeonInvitations } from "@/application/neon-invitations";
import { NeonInvitationClient } from "./neon-client";
import { PostgresNeonInviteStore } from "./neon-store";
export function neonRequestOrigin(request: Request) {
  if (request.headers.get("origin") !== new URL(SITE_URL).origin)
    throw new NeonInviteError("Forbidden origin", 403);
}
export function neonError(error: unknown) {
  if (error instanceof NeonInviteError)
    return NextResponse.json(
      { error: error.message, ...(error.code ? { code: error.code } : {}) },
      { status: error.status },
    );
  if (error instanceof z.ZodError)
    return NextResponse.json(
      { error: "Invalid invitation request" },
      { status: 400 },
    );
  const code =
    (error as { code?: string; cause?: { code?: string } })?.code ||
    (error as { cause?: { code?: string } })?.cause?.code;
  if (code === "42P01")
    return NextResponse.json(
      {
        error:
          "Neon invitation setup is incomplete. Ask the operator to apply migration 022.",
      },
      { status: 503 },
    );
  if (code === "23514")
    return NextResponse.json(
      {
        error:
          "Your organization cannot add members right now. Contact its administrator.",
      },
      { status: 409 },
    );
  // No upstream bodies, tokens, SQL parameters or recipient data in logs/responses.
  console.error("[neon-invitations] request failed", {
    code: code || "unexpected",
  });
  return NextResponse.json(
    { error: "The invitation could not be completed. Please try again." },
    { status: 503 },
  );
}
export async function neonRuntime() {
  if (process.env.APP_DATA_MODE !== "postgres")
    throw new NeonInviteError(
      "Neon invitations require PostgreSQL and real Neon sign-in.",
      503,
    );
  const provider = new NeonInvitationClient(
    (await cookies()).get("kept_session")?.value ?? null,
  );
  const store = new PostgresNeonInviteStore();
  return { provider, store, service: new NeonInvitations(store, provider) };
}
function configured() {
  if (process.env.NEON_INVITATION_EMAILS_ENABLED !== "true")
    throw new NeonInviteError(
      "Enable Neon organization invitation emails and email verification, then finish invitation setup.",
      503,
    );
}
export async function sendNeonInvite(request: Request) {
  try {
    neonRequestOrigin(request);
    configured();
    const { service } = await neonRuntime();
    const record = await service.send(await request.json());
    return NextResponse.json(
      {
        deliveryProvider: "neon",
        invitationSubmitted: true,
        invite: {
          id: record.id,
          email: record.email,
          role: record.role,
          expiresAt: record.expiresAt.toISOString(),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return neonError(error);
  }
}
export async function revokeNeonInvite(request: Request, id: string) {
  try {
    neonRequestOrigin(request);
    z.string().uuid().parse(id);
    const { service, store, provider } = await neonRuntime();
    const user = await provider.user(),
      actor = await store.actor(user);
    if (!can(actor, "members:invite"))
      throw new NeonInviteError("Forbidden", 403);
    const record = await store.byId(actor.orgId, id);
    if (!record) {
      // Legacy invitations remain revocable after selecting Neon delivery.
      const result = await getAuthDb().execute(
        sql`update organization_invites set revoked_at=now() where id=${id} and org_id=${actor.orgId} and accepted_at is null returning id`,
      );
      return NextResponse.json(
        result.length ? { success: true } : { error: "Invitation not found" },
        { status: result.length ? 200 : 404 },
      );
    }
    return NextResponse.json(await service.revoke(id));
  } catch (error) {
    return neonError(error);
  }
}
export async function listNeonInvites() {
  try {
    const { provider, store } = await neonRuntime(),
      user = await provider.user(),
      actor = await store.actor(user);
    if (!can(actor, "members:invite"))
      throw new NeonInviteError("Forbidden", 403);
    const result = await getAuthDb()
      .execute(sql`select id,email,role,team_id,invited_by,expires_at,accepted_at,revoked_at,created_at,'member' as purpose from organization_invites where org_id=${actor.orgId}
      union all select id,email,kept_role as role,null::uuid as team_id,created_by as invited_by,expires_at,case when state='accepted' then created_at else null end as accepted_at,case when state in ('revoked','failed') then created_at else null end as revoked_at,created_at,purpose from kept_neon_invitation_links where org_id=${actor.orgId} and purpose='admin_access'`);
    const invites = result.map((row) => ({
      id: row.id,
      email: row.email,
      role: row.role,
      teamId: row.team_id,
      invitedBy: row.invited_by,
      purpose: row.purpose,
      expiresAt: new Date(row.expires_at as string).toISOString(),
      acceptedAt: row.accepted_at
        ? new Date(row.accepted_at as string).toISOString()
        : null,
      revokedAt: row.revoked_at
        ? new Date(row.revoked_at as string).toISOString()
        : null,
      createdAt: new Date(row.created_at as string).toISOString(),
      status: row.accepted_at
        ? "accepted"
        : row.revoked_at
          ? "revoked"
          : new Date(row.expires_at as string).getTime() <= Date.now()
            ? "expired"
            : "pending",
    }));
    let canEnableAdmins = false;
    const org = await store.organizationLink(actor.orgId);
    if (org && org.authBase === provider.authBase) {
      try {
        const native = await provider.organization(org.neonOrgId);
        canEnableAdmins = !!native.members?.some(
          (m) =>
            m.userId === user.id &&
            m.role
              .split(",")
              .some((r) => ["admin", "owner"].includes(r.trim())),
        );
      } catch {
        /* Existing Kept admins need one native invitation before sending. */
      }
    }
    return NextResponse.json(
      {
        invites,
        deliveryProvider: "neon",
        canEnableAdmins,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return neonError(error);
  }
}
export async function neonAcceptance(request: Request, accept: boolean) {
  try {
    if (accept) neonRequestOrigin(request);
    const id = accept
      ? z
          .object({ invitationId: z.string().min(1).max(200) })
          .strict()
          .parse(await request.json()).invitationId
      : z
          .string()
          .min(1)
          .max(200)
          .parse(new URL(request.url).searchParams.get("invitationId"));
    const { service } = await neonRuntime();
    return NextResponse.json(
      accept ? await service.accept(id) : await service.preview(id),
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return neonError(error);
  }
}
export async function neonAdminAccess(request: Request) {
  try {
    neonRequestOrigin(request);
    configured();
    const { memberId } = z
      .object({ memberId: z.string().uuid() })
      .strict()
      .parse(await request.json());
    const { service } = await neonRuntime();
    const record = await service.enableAdmin(memberId);
    return NextResponse.json(
      {
        success: true,
        invitationSubmitted: true,
        deliveryProvider: "neon",
        ...("alreadyEnabled" in record
          ? { alreadyEnabled: true }
          : { inviteId: record.id }),
      },
      { status: 201 },
    );
  } catch (error) {
    return neonError(error);
  }
}
