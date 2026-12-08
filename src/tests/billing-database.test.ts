import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
let db: PGlite;
const org = "00000000-0000-0000-0000-000000000001",
  other = "00000000-0000-0000-0000-000000000002";
async function reset() {
  await db.exec("TRUNCATE organizations CASCADE");
  await db.query("INSERT INTO organizations(id) VALUES ($1), ($2)", [
    org,
    other,
  ]);
}
async function member(email: string, active = true) {
  return db.query("INSERT INTO people(org_id,email,active) VALUES ($1,$2,$3)", [
    org,
    email,
    active,
  ]);
}
async function invite(email: string) {
  return db.query(
    "INSERT INTO organization_invites(org_id,email) VALUES ($1,$2)",
    [org, email],
  );
}
async function state(status: string, capacity: number) {
  await db.query(
    "UPDATE organization_billing SET state = jsonb_build_object('status',$1::text,'capacity',$2::integer) WHERE org_id=$3",
    [status, capacity, org],
  );
}
describe("billing migration and Postgres triggers (embedded, no external database)", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`CREATE ROLE kept_app; CREATE FUNCTION auth_get_current_org_id() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('app.current_org_id',true),'')::uuid $$;
      CREATE TABLE organizations(id uuid PRIMARY KEY);
      CREATE TABLE people(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),org_id uuid REFERENCES organizations(id),email text NOT NULL,active boolean DEFAULT true);
      CREATE TABLE organization_invites(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),org_id uuid REFERENCES organizations(id),email text NOT NULL,expires_at timestamptz DEFAULT now()+interval '7 days',accepted_at timestamptz,revoked_at timestamptz);
      INSERT INTO organizations VALUES ('00000000-0000-0000-0000-000000000099');`);
    await db.exec(readFileSync("drizzle/019_organization_billing.sql", "utf8"));
    await db.exec(readFileSync("drizzle/020_trial_payment_policy.sql", "utf8"));
  }, 30000);
  afterAll(async () => {
    await db?.close();
  });
  it("leaves existing organizations grandfathered", async () => {
    expect(
      (
        await db.query(
          "SELECT * FROM organization_billing WHERE org_id='00000000-0000-0000-0000-000000000099'",
        )
      ).rows,
    ).toHaveLength(0);
  });
  it("creates a 10-seat trial only for new organizations", async () => {
    await reset();
    const result = await db.query<{
      state: { status: string; capacity: number };
    }>("SELECT state FROM organization_billing WHERE org_id=$1", [org]);
    expect(result.rows[0].state).toMatchObject({
      status: "trialing",
      capacity: 10,
    });
  });
  it("counts pending invitations and blocks oversubscription", async () => {
    await reset();
    await state("active", 2);
    await member("a@test");
    await invite("b@test");
    await expect(member("c@test")).rejects.toThrow("capacity");
    await expect(invite("d@test")).rejects.toThrow("capacity");
  });
  it("atomically converts an invitation reservation into a membership", async () => {
    await reset();
    await state("active", 1);
    await invite("a@test");
    await db.transaction(async (tx) => {
      await tx.query(
        "UPDATE organization_invites SET accepted_at=now() WHERE org_id=$1",
        [org],
      );
      await tx.query("INSERT INTO people(org_id,email) VALUES($1,'a@test')", [
        org,
      ]);
    });
    await expect(member("b@test")).rejects.toThrow("capacity");
  });
  it("expired and revoked invitations release capacity", async () => {
    await reset();
    await state("active", 1);
    await invite("a@test");
    await db.exec("UPDATE organization_invites SET revoked_at=now()");
    await invite("b@test");
    await db.exec(
      "UPDATE organization_invites SET expires_at=now()-interval '1 second'",
    );
    await member("c@test");
  });
  it("reactivation and direct inserts cannot bypass the guard", async () => {
    await reset();
    await state("active", 1);
    await member("a@test");
    await member("b@test", false);
    await expect(
      db.exec("UPDATE people SET active=true WHERE email='b@test'"),
    ).rejects.toThrow("capacity");
  });
  it("payment failure blocks additions but permits deactivation", async () => {
    await reset();
    await member("a@test");
    await state("past_due", 10);
    await expect(member("b@test")).rejects.toThrow("capacity");
    await db.exec("UPDATE people SET active=false");
  });
  it("preserves members through scheduled and completed cancellation and blocks new reservations afterward", async () => {
    await reset();
    await state("active", 10);
    await member("kept@test");
    await db.query(
      "UPDATE organization_billing SET state=state || $1::jsonb WHERE org_id=$2",
      [JSON.stringify({ cancelAtPeriodEnd: true }), org],
    );
    await invite("reserved@test");
    await state("canceled", 10);
    await expect(invite("new@test")).rejects.toThrow("capacity");
    await expect(member("reserved@test")).rejects.toThrow("capacity");
    expect(
      (await db.query("SELECT email,active FROM people WHERE org_id=$1", [org]))
        .rows,
    ).toEqual([{ email: "kept@test", active: true }]);
  });
  it("seat limits are tenant-specific", async () => {
    await reset();
    await state("canceled", 1);
    await db.query("INSERT INTO people(org_id,email) VALUES($1,'other@test')", [
      other,
    ]);
    await expect(member("a@test")).rejects.toThrow();
  });
  it("application role cannot write billing records or read other tenants", async () => {
    await reset();
    await db.exec(`SET ROLE kept_app; SET app.current_org_id='${org}'`);
    try {
      expect(
        (await db.query("SELECT * FROM organization_billing")).rows,
      ).toHaveLength(1);
      await expect(
        db.exec("UPDATE organization_billing SET state='{}'"),
      ).rejects.toThrow("permission denied");
    } finally {
      await db.exec("RESET ROLE");
    }
  });
});
