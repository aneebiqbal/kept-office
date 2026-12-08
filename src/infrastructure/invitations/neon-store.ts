import { randomUUID, randomBytes, createHash } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import { getAuthDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import type { NeonInviteStore } from "@/application/neon-invitations";
import {
  NeonInviteError,
  adminRole,
  type NeonUser,
  type NeonActor,
  type NeonOrganizationLink,
  type NeonInvitationLink,
  type NeonInvitation,
} from "@/domain/invites/neon";
type Row = Record<string, unknown>;
const date = (v: unknown) => (v == null ? null : new Date(v as string | Date));
function link(r: Row): NeonInvitationLink {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    authBase: String(r.auth_base),
    inviteId: r.invite_id ? String(r.invite_id) : null,
    targetPersonId: r.target_person_id ? String(r.target_person_id) : null,
    purpose: r.purpose as NeonInvitationLink["purpose"],
    email: String(r.email),
    role: String(r.kept_role),
    teamId: r.team_id ? String(r.team_id) : null,
    createdBy: String(r.created_by),
    inviterAuthId: String(r.inviter_auth_id),
    neonInvitationId: r.neon_invitation_id
      ? String(r.neon_invitation_id)
      : null,
    state: r.state as NeonInvitationLink["state"],
    expiresAt: date(r.expires_at)!,
    inviteAcceptedAt: date(r.invite_accepted_at),
    inviteRevokedAt: date(r.invite_revoked_at),
  };
}
export class PostgresNeonInviteStore implements NeonInviteStore {
  constructor(private db: DbRunner = getAuthDb()) {}
  private async rows(q: SQL) {
    return Array.from(await this.db.execute(q)) as Row[];
  }
  async locked<T>(
    orgId: string,
    fn: (store: NeonInviteStore) => Promise<T>,
  ): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${orgId},0))`,
      );
      return fn(new PostgresNeonInviteStore(tx as unknown as DbRunner));
    });
  }
  async actor(user: NeonUser): Promise<NeonActor> {
    const [row] = await this.rows(sql`select * from get_auth_user(${user.id})`);
    if (
      !row?.person_active ||
      !row.org_id ||
      String(row.person_email).toLowerCase() !== user.email
    )
      throw new NeonInviteError(
        "Sign in with an active organization account",
        401,
      );
    return {
      ...user,
      personId: String(row.person_id),
      orgId: String(row.org_id),
      role: String(row.person_role),
      active: true,
    };
  }
  async organization(orgId: string) {
    const [r] = await this.rows(
      sql`select name,slug from organizations where id=${orgId}`,
    );
    if (!r) throw new NeonInviteError("Organization not found", 404);
    return { name: String(r.name), slug: String(r.slug) };
  }
  async organizationLink(orgId: string): Promise<NeonOrganizationLink | null> {
    const [r] = await this.rows(
      sql`select * from kept_neon_organization_links where org_id=${orgId}`,
    );
    return r
      ? {
          orgId: String(r.org_id),
          authBase: String(r.auth_base),
          neonOrgId: String(r.neon_org_id),
        }
      : null;
  }
  async saveOrganizationLink(
    actor: NeonActor,
    authBase: string,
    neonOrgId: string,
  ) {
    await this.db.execute(
      sql`insert into kept_neon_organization_links(org_id,auth_base,neon_org_id,created_by) values(${actor.orgId},${authBase},${neonOrgId},${actor.personId})`,
    );
    return { orgId: actor.orgId, authBase, neonOrgId };
  }
  async recipient(orgId: string, email: string, teamId: string | null) {
    const [person] = await this.rows(
      sql`select org_id,active from people where lower(email)=${email}`,
    );
    if (person && person.active === false)
      throw new NeonInviteError(
        "This account is inactive. Contact your administrator.",
        409,
      );
    if (person?.org_id)
      throw new NeonInviteError(
        person.org_id === orgId
          ? "This person is already a member. Use Enable invitations for an existing admin."
          : "This account already belongs to another workspace. Contact its administrator.",
        409,
      );
    if (teamId) {
      const [team] = await this.rows(
        sql`select id from teams where id=${teamId} and org_id=${orgId} and not archived`,
      );
      if (!team) throw new NeonInviteError("Team not found", 404);
    }
  }
  async adminTarget(orgId: string, personId: string) {
    const [p] = await this.rows(
      sql`select id,email,role,auth_user_id from people where id=${personId} and org_id=${orgId} and active`,
    );
    if (!p || !adminRole(String(p.role)))
      throw new NeonInviteError("Administrator not found", 404);
    return {
      id: String(p.id),
      email: String(p.email).toLowerCase(),
      role: String(p.role),
      authUserId: p.auth_user_id ? String(p.auth_user_id) : null,
    };
  }
  async pending(
    orgId: string,
    email: string,
    purpose: NeonInvitationLink["purpose"],
  ) {
    const [r] = await this.rows(
      sql`select l.*,i.accepted_at as invite_accepted_at,i.revoked_at as invite_revoked_at from kept_neon_invitation_links l left join organization_invites i on i.id=l.invite_id where l.org_id=${orgId} and l.email=${email} and l.purpose=${purpose} and l.state in ('preparing','sent') and l.expires_at>now() and i.accepted_at is null and i.revoked_at is null order by l.created_at desc limit 1`,
    );
    if (r) return link(r);
    if (purpose === "member") {
      const [existing] = await this.rows(
        sql`select id from organization_invites where org_id=${orgId} and lower(email)=${email} and accepted_at is null and revoked_at is null and expires_at>now()`,
      );
      if (existing)
        throw new NeonInviteError(
          "An invitation has already been sent to this email",
          409,
        );
    }
    return null;
  }
  async prepare(
    actor: NeonActor,
    authBase: string,
    email: string,
    role: string,
    teamId: string | null,
    targetPersonId?: string,
  ) {
    const id = randomUUID(),
      expiresAt = new Date(Date.now() + 7 * 86400000),
      purpose = targetPersonId ? "admin_access" : "member";
    if (!targetPersonId) {
      const hash = createHash("sha256").update(randomBytes(32)).digest("hex");
      await this.db.execute(
        sql`insert into organization_invites(id,org_id,email,role,team_id,token_hash,invited_by,expires_at) values(${id},${actor.orgId},${email},${role},${teamId},${hash},${actor.personId},${expiresAt.toISOString()})`,
      );
    }
    await this.db.execute(
      sql`insert into kept_neon_invitation_links(id,org_id,auth_base,invite_id,target_person_id,purpose,email,kept_role,team_id,created_by,inviter_auth_id,expires_at) values(${id},${actor.orgId},${authBase},${targetPersonId ? null : id},${targetPersonId ?? null},${purpose},${email},${role},${teamId},${actor.personId},${actor.id},${expiresAt.toISOString()})`,
    );
    return (await this.byId(actor.orgId, id))!;
  }
  async bind(record: NeonInvitationLink, native: NeonInvitation) {
    const expires = new Date(
      Math.min(record.expiresAt.getTime(), native.expiresAt.getTime()),
    );
    const persisted = await this.byId(record.orgId, record.id);
    if (
      !persisted ||
      (persisted.neonInvitationId && persisted.neonInvitationId !== native.id)
    )
      throw new NeonInviteError("Invitation binding changed", 409);
    const firstBinding = !persisted.neonInvitationId;
    await this.db.execute(
      sql`update kept_neon_invitation_links set neon_invitation_id=${native.id},expires_at=${expires.toISOString()},state=case when state='preparing' then 'sent' else state end where id=${record.id} and org_id=${record.orgId}`,
    );
    if (record.inviteId)
      await this.db.execute(
        sql`update organization_invites set expires_at=${expires.toISOString()} where id=${record.inviteId}`,
      );
    if (firstBinding && record.inviteId)
      await this.db.execute(
        sql`insert into activity_events(org_id,actor_id,event_type,payload) values(${record.orgId},${record.createdBy},'USER_INVITED',${JSON.stringify({ inviteId: record.inviteId, email: record.email, role: record.role, provider: "neon" })}::jsonb)`,
      );
    return (await this.byId(record.orgId, record.id))!;
  }
  async fail(record: NeonInvitationLink) {
    const changed = await this.db.execute(
      sql`update kept_neon_invitation_links set state='failed' where id=${record.id} and org_id=${record.orgId} and state='preparing' returning id`,
    );
    if (changed.length && record.inviteId)
      await this.db.execute(
        sql`update organization_invites set revoked_at=now() where id=${record.inviteId} and accepted_at is null`,
      );
  }
  async byNative(authBase: string, id: string) {
    const [r] = await this.rows(
      sql`select l.*,i.accepted_at as invite_accepted_at,i.revoked_at as invite_revoked_at from kept_neon_invitation_links l left join organization_invites i on i.id=l.invite_id where l.auth_base=${authBase} and l.neon_invitation_id=${id}`,
    );
    return r ? link(r) : null;
  }
  async recover(authBase: string, native: NeonInvitation) {
    const [r] = await this.rows(
      sql`select l.*,i.accepted_at as invite_accepted_at,i.revoked_at as invite_revoked_at from kept_neon_invitation_links l join kept_neon_organization_links o on o.org_id=l.org_id left join organization_invites i on i.id=l.invite_id where l.auth_base=${authBase} and o.auth_base=${authBase} and o.neon_org_id=${native.organizationId} and l.email=${native.email.toLowerCase()} and l.inviter_auth_id=${native.inviterId} and l.neon_invitation_id is null and l.state='preparing' and l.expires_at>now() order by l.created_at desc limit 1`,
    );
    return r ? link(r) : null;
  }
  async byId(orgId: string, id: string) {
    const [r] = await this.rows(
      sql`select l.*,i.accepted_at as invite_accepted_at,i.revoked_at as invite_revoked_at from kept_neon_invitation_links l left join organization_invites i on i.id=l.invite_id where l.id=${id} and l.org_id=${orgId}`,
    );
    return r ? link(r) : null;
  }
  async acceptedInvitation(
    id: string,
    authUserId: string,
  ): Promise<NeonInvitation | null> {
    // Read the managed record only: the native accept API owns these tables.
    // Bind recovery to the provider-authenticated member, never an email claim alone.
    const [row] = await this.rows(sql`
      select i.id::text as id,i."organizationId"::text as organization_id,
        i.email,i.role,i.status,i."inviterId"::text as inviter_id,i."expiresAt" as expires_at
      from neon_auth.invitation i
      where i.id::text=${id} and i.status='accepted'
        and exists(select 1 from neon_auth.member m
          where m."organizationId"=i."organizationId" and m."userId"::text=${authUserId})
    `);
    if (!row) return null;
    return {
      id: String(row.id),
      organizationId: String(row.organization_id),
      email: String(row.email).toLowerCase(),
      role: String(row.role),
      status: String(row.status),
      inviterId: String(row.inviter_id),
      expiresAt: new Date(row.expires_at as string),
    };
  }
  async acceptLocal(record: NeonInvitationLink, user: NeonUser) {
    const rows = await this.rows(
      sql`select * from people where auth_user_id=${user.id} or lower(email)=${user.email} for update`,
    );
    const p = rows.find((p) => p.auth_user_id === user.id) || rows[0];
    if (
      p &&
      (!p.active ||
        String(p.email).toLowerCase() !== user.email ||
        (p.auth_user_id && p.auth_user_id !== user.id) ||
        (p.org_id && p.org_id !== record.orgId))
    )
      throw new NeonInviteError(
        "This account cannot join this workspace. Contact your administrator.",
        403,
      );
    if (record.purpose === "admin_access") {
      if (
        !p ||
        p.id !== record.targetPersonId ||
        p.org_id !== record.orgId ||
        !adminRole(String(p.role))
      )
        throw new NeonInviteError("Administrator access has changed", 403);
      if (!p.auth_user_id)
        await this.db.execute(
          sql`update people set auth_user_id=${user.id},updated_at=now() where id=${p.id}`,
        );
    } else {
      if (!record.inviteId)
        throw new NeonInviteError("Invalid invitation", 409);
      const [invite] = await this.rows(
        sql`select * from organization_invites where id=${record.inviteId} for update`,
      );
      if (
        !invite ||
        invite.org_id !== record.orgId ||
        String(invite.email).toLowerCase() !== user.email ||
        invite.role !== record.role ||
        (invite.team_id ?? null) !== record.teamId ||
        invite.accepted_at ||
        invite.revoked_at ||
        date(invite.expires_at)!.getTime() <= Date.now()
      )
        throw new NeonInviteError("Invitation is no longer available", 410);
      await this.db.execute(
        sql`update organization_invites set accepted_at=now() where id=${record.inviteId}`,
      );
      const personId = p ? String(p.id) : randomUUID();
      if (p)
        await this.db.execute(
          sql`update people set org_id=${record.orgId},role=${record.role}::person_role,auth_user_id=${user.id},updated_at=now() where id=${personId}`,
        );
      else
        await this.db.execute(
          sql`insert into people(id,org_id,auth_user_id,name,email,role) values(${personId},${record.orgId},${user.id},${user.name || user.email},${user.email},${record.role}::person_role)`,
        );
      if (record.teamId) {
        const [team] = await this.rows(
          sql`select id from teams where id=${record.teamId} and org_id=${record.orgId} and not archived`,
        );
        if (!team)
          throw new NeonInviteError(
            "The invited team is no longer available",
            409,
          );
        await this.db.execute(
          sql`insert into team_members(team_id,person_id) values(${record.teamId},${personId}) on conflict(team_id,person_id) do nothing`,
        );
      }
      await this.db.execute(
        sql`insert into activity_events(org_id,actor_id,event_type,payload) values(${record.orgId},${personId},'INVITE_ACCEPTED',${JSON.stringify({ inviteId: record.inviteId, role: record.role, provider: "neon" })}::jsonb)`,
      );
    }
    await this.db.execute(
      sql`update kept_neon_invitation_links set state='accepted' where id=${record.id}`,
    );
    return this.organization(record.orgId);
  }
  async revokeLocal(record: NeonInvitationLink) {
    await this.db.execute(
      sql`update kept_neon_invitation_links set state='revoked' where id=${record.id}`,
    );
    if (record.inviteId)
      await this.db.execute(
        sql`update organization_invites set revoked_at=now() where id=${record.inviteId} and accepted_at is null`,
      );
  }
}
