import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { SQL } from "drizzle-orm";
import { PgDialect } from "drizzle-orm/pg-core";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
vi.mock("@/infrastructure/db", () => ({
  getAuthDb: () => {
    throw Error("External database access is forbidden in this test");
  },
}));
import { PostgresNeonInviteStore } from "@/infrastructure/invitations/neon-store";
import type { DbRunner } from "@/infrastructure/db/transaction";
import type { NeonActor } from "@/domain/invites/neon";
let pg: PGlite, store: PostgresNeonInviteStore;
const org = randomUUID(),
  other = randomUUID(),
  actorId = randomUUID(),
  team = randomUUID(),
  otherAdmin = randomUUID(),
  otherTeam = randomUUID();
const actor: NeonActor = {
  id: "native-admin",
  personId: actorId,
  orgId: org,
  name: "Admin",
  email: "admin@example.test",
  emailVerified: true,
  role: "admin",
  active: true,
};
const authBase = "https://auth.example.test";
const migration = readFileSync(
  "drizzle/022_neon_organization_invitations.sql",
  "utf8",
);
function adapter(database: ReturnType<typeof drizzle>): DbRunner {
  return {
    execute: async (query: SQL) => {
      // Embedded PostgreSQL accepts Date objects. The production postgres-js
      // text-parameter serializer rejects them, so exercise that boundary too.
      const { params } = new PgDialect().sqlToQuery(query);
      if (params.some((value) => value instanceof Date))
        throw new TypeError(
          "Raw Date parameter is incompatible with postgres-js",
        );
      return (await database.execute(query)).rows;
    },
    transaction: async <T>(fn: (transaction: DbRunner) => Promise<T>) =>
      database.transaction((tx) =>
        fn(adapter(tx as unknown as typeof database)),
      ),
  } as unknown as DbRunner;
}
async function prepared(
  email: string,
  role = "developer",
  teamId: string | null = null,
) {
  const record = await store.locked(org, (s) =>
    s.prepare(actor, authBase, email, role, teamId),
  );
  return store.locked(org, (s) =>
    s.bind(record, {
      id: randomUUID(),
      organizationId: "native-org",
      email,
      role: role === "admin" ? "admin" : "member",
      status: "pending",
      inviterId: actor.id,
      expiresAt: new Date(Date.now() + 86400000),
    }),
  );
}
describe("Neon invitation link migration and real SQL adapter (embedded only)", () => {
  it("recovers only accepted managed invitations with the provider-authenticated native member", async () => {
    await pg.exec(`create schema if not exists neon_auth;
      create table neon_auth.invitation(id uuid primary key,"organizationId" uuid,email text,role text,status text,"inviterId" uuid,"expiresAt" timestamptz);
      create table neon_auth.member(id uuid primary key,"organizationId" uuid,"userId" uuid);`);
    const id = randomUUID(),
      nativeOrg = randomUUID(),
      authUser = randomUUID(),
      inviter = randomUUID();
    await pg.query(
      `insert into neon_auth.invitation values($1,$2,'recipient@example.test','member','pending',$3,$4)`,
      [id, nativeOrg, inviter, new Date(Date.now() + 86400000).toISOString()],
    );
    await pg.query(`insert into neon_auth.member values($1,$2,$3)`, [
      randomUUID(),
      nativeOrg,
      authUser,
    ]);
    expect(await store.acceptedInvitation(id, authUser)).toBeNull();
    await pg.query(
      `update neon_auth.invitation set status='accepted' where id=$1`,
      [id],
    );
    await expect(store.acceptedInvitation(id, authUser)).resolves.toMatchObject(
      {
        id,
        organizationId: nativeOrg,
        inviterId: inviter,
        status: "accepted",
        email: "recipient@example.test",
      },
    );
    expect(await store.acceptedInvitation(id, randomUUID())).toBeNull();
    await pg.query(`delete from neon_auth.member where "userId"=$1`, [
      authUser,
    ]);
    expect(await store.acceptedInvitation(id, authUser)).toBeNull();
  });
  it("models the production driver boundary instead of silently accepting raw dates", async () => {
    const { sql } = await import("drizzle-orm");
    const execute = vi.fn();
    const restricted = adapter({ execute } as unknown as ReturnType<
      typeof drizzle
    >);
    await expect(
      restricted.execute(sql`select ${new Date()}::timestamptz`),
    ).rejects.toThrow("Raw Date parameter");
    expect(execute).not.toHaveBeenCalled();
  });
  beforeAll(async () => {
    pg = new PGlite();
    for (const file of [
      "db/dev/0000_full_schema_baseline.sql",
      "db/dev/0001_local_security.sql",
    ])
      await pg.exec(readFileSync(file, "utf8"));
    await pg.query(
      "INSERT INTO organizations(id,name,slug) VALUES($1,'Organization','native-org'),($2,'Other','other')",
      [org, other],
    );
    await pg.query(
      "INSERT INTO people(id,org_id,auth_user_id,name,email,role) VALUES($1,$2,'native-admin','Admin','admin@example.test','admin'),($3,$4,'other-admin','Other','other@example.test','admin')",
      [actorId, org, otherAdmin, other],
    );
    await pg.query(
      "INSERT INTO teams(id,org_id,name) VALUES($1,$2,'Our team'),($3,$4,'Other team')",
      [team, org, otherTeam, other],
    );
    const legacy = randomUUID();
    await pg.query(
      "INSERT INTO organization_invites(id,org_id,email,role,token_hash,invited_by,expires_at) VALUES($1,$2,'legacy@example.test','developer','legacy-placeholder',$3,now()+interval '7 days')",
      [legacy, org, actorId],
    );
    const before = (await pg.query("SELECT * FROM organization_invites")).rows;
    await pg.exec(migration);
    await pg.exec(migration);
    expect((await pg.query("SELECT * FROM organization_invites")).rows).toEqual(
      before,
    );
    store = new PostgresNeonInviteStore(adapter(drizzle(pg)));
    await store.locked(org, (s) =>
      s.saveOrganizationLink(actor, authBase, "native-org"),
    );
  }, 30000);
  afterAll(async () => {
    await pg?.close();
  });
  it("keeps link tables owner-only with forced row security", async () => {
    const flags = await pg.query<{
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
    }>(
      "SELECT relrowsecurity,relforcerowsecurity FROM pg_class WHERE relname IN ('kept_neon_organization_links','kept_neon_invitation_links')",
    );
    expect(flags.rows).toHaveLength(2);
    expect(
      flags.rows.every((r) => r.relrowsecurity && r.relforcerowsecurity),
    ).toBe(true);
    await pg.exec("SET ROLE kept_app");
    try {
      await expect(
        pg.exec("SELECT * FROM kept_neon_invitation_links"),
      ).rejects.toThrow("permission denied");
    } finally {
      await pg.exec("RESET ROLE");
    }
  });
  it("accepts into Kept with the stored Team Lead role and correct team", async () => {
    const record = await prepared("lead@example.test", "team_lead", team);
    await store.locked(org, (s) =>
      s.acceptLocal(record, {
        id: "new-native-lead",
        email: record.email,
        name: "New lead",
        emailVerified: true,
      }),
    );
    const p = (
      await pg.query<{ id: string; role: string; org_id: string }>(
        "SELECT id,role,org_id FROM people WHERE auth_user_id='new-native-lead'",
      )
    ).rows[0];
    expect(p).toMatchObject({ role: "team_lead", org_id: org });
    expect(
      (
        await pg.query(
          "SELECT * FROM team_members WHERE team_id=$1 AND person_id=$2",
          [team, p.id],
        )
      ).rows,
    ).toHaveLength(1);
    expect((await store.byId(org, record.id))?.state).toBe("accepted");
  });
  it("logs a binding only once when recovering a provider callback race", async () => {
    const record = await store.locked(org, (s) =>
      s.prepare(actor, authBase, "race@example.test", "qa", null),
    );
    const native = {
      id: randomUUID(),
      organizationId: "native-org",
      email: record.email,
      role: "member",
      status: "pending",
      inviterId: actor.id,
      expiresAt: new Date(Date.now() + 86400000),
    };
    await store.locked(org, (s) => s.bind(record, native));
    await store.locked(org, (s) => s.bind(record, native));
    expect(
      (
        await pg.query<{ count: number }>(
          "SELECT count(*)::integer AS count FROM activity_events WHERE event_type='USER_INVITED' AND payload->>'inviteId'=$1",
          [record.id],
        )
      ).rows[0].count,
    ).toBe(1);
  });
  it("keeps revoked invitations from creating a membership", async () => {
    const record = await prepared("revoked@example.test");
    await store.locked(org, (s) => s.revokeLocal(record));
    await expect(
      store.locked(org, (s) =>
        s.acceptLocal(record, {
          id: "revoked-user",
          email: record.email,
          name: "Revoked",
          emailVerified: true,
        }),
      ),
    ).rejects.toThrow("no longer available");
    expect(
      (await pg.query("SELECT id FROM people WHERE email=$1", [record.email]))
        .rows,
    ).toHaveLength(0);
  });
  it("rolls back acceptance if the requested team was archived", async () => {
    const archived = randomUUID();
    await pg.query(
      "INSERT INTO teams(id,org_id,name) VALUES($1,$2,'Later archived')",
      [archived, org],
    );
    const record = await prepared(
      "archived-team@example.test",
      "developer",
      archived,
    );
    await pg.query("UPDATE teams SET archived=true WHERE id=$1", [archived]);
    await expect(
      store.locked(org, (s) =>
        s.acceptLocal(record, {
          id: "archived-user",
          email: record.email,
          name: "Member",
          emailVerified: true,
        }),
      ),
    ).rejects.toThrow("team is no longer available");
    const rows = await pg.query<{ accepted_at: unknown }>(
      "SELECT accepted_at FROM organization_invites WHERE id=$1",
      [record.inviteId],
    );
    expect(rows.rows[0].accepted_at).toBeNull();
    expect(
      (await pg.query("SELECT id FROM people WHERE email=$1", [record.email]))
        .rows,
    ).toHaveLength(0);
  });
  it("rejects cross-tenant teams and existing-account transfers", async () => {
    await expect(
      store.recipient(org, "fresh@example.test", otherTeam),
    ).rejects.toThrow("Team not found");
    await expect(
      store.recipient(org, "other@example.test", null),
    ).rejects.toThrow("another workspace");
    await expect(store.adminTarget(org, otherAdmin)).rejects.toThrow(
      "Administrator not found",
    );
  });
  it("enables an existing administrator without adding another member or changing roles", async () => {
    const target = randomUUID();
    await pg.query(
      "INSERT INTO people(id,org_id,name,email,role) VALUES($1,$2,'Existing admin','connect-admin@example.test','admin')",
      [target, org],
    );
    const before = (
      await pg.query<{ count: number }>(
        "SELECT count(*)::integer as count FROM people",
      )
    ).rows[0].count;
    const record = await store.locked(org, (s) =>
      s.prepare(
        actor,
        authBase,
        "connect-admin@example.test",
        "admin",
        null,
        target,
      ),
    );
    await store.locked(org, (s) =>
      s.acceptLocal(record, {
        id: "connected-native-admin",
        email: record.email,
        name: "Admin",
        emailVerified: true,
      }),
    );
    const p = (
      await pg.query<{ role: string; auth_user_id: string }>(
        "SELECT role,auth_user_id FROM people WHERE id=$1",
        [target],
      )
    ).rows[0];
    expect(p).toEqual({
      role: "admin",
      auth_user_id: "connected-native-admin",
    });
    expect(
      (
        await pg.query<{ count: number }>(
          "SELECT count(*)::integer as count FROM people",
        )
      ).rows[0].count,
    ).toBe(before);
    expect(
      (
        await pg.query("SELECT id FROM organization_invites WHERE email=$1", [
          record.email,
        ])
      ).rows,
    ).toHaveLength(0);
  });
  it("rejects accepting under a different provider identity", async () => {
    const record = await prepared("identity@example.test");
    await pg.query(
      "INSERT INTO people(org_id,auth_user_id,name,email,role) VALUES(null,'bound-identity','Existing', $1,'developer')",
      [record.email],
    );
    await expect(
      store.locked(org, (s) =>
        s.acceptLocal(record, {
          id: "other-identity",
          email: record.email,
          name: "Other",
          emailVerified: true,
        }),
      ),
    ).rejects.toThrow("cannot join");
  });
});
