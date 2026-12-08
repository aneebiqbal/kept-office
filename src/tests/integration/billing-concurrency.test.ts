import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { randomUUID } from "node:crypto";

const url = process.env.BILLING_TEST_DATABASE_URL;
if (url && !["127.0.0.1", "localhost", "[::1]"].includes(new URL(url).hostname)) {
  throw new Error("Billing concurrency tests require an explicitly configured disposable loopback database");
}
describe.skipIf(!url)("billing capacity with real concurrent Postgres connections", () => {
  let sql: ReturnType<typeof postgres>;
  let orgId: string;
  beforeAll(async () => {
    sql = postgres(url!, { max: 12 });
    const [org] = await sql`INSERT INTO organizations(name,slug,timezone) VALUES (${"Billing concurrency test"},${`billing-test-${randomUUID()}`},${"UTC"}) RETURNING id`;
    orgId = org.id;
  });
  afterAll(async () => {
    if (orgId) await sql`DELETE FROM organizations WHERE id=${orgId}`;
    await sql?.end();
  });
  it("allows exactly one concurrent member or invite for the last seat", async () => {
    await sql`UPDATE organization_billing SET state=${sql.json({status:"active",capacity:1})} WHERE org_id=${orgId}`;
    const members = await Promise.allSettled(Array.from({length:10},(_,i) => sql`INSERT INTO people(org_id,name,email,role) VALUES (${orgId},${`Member ${i}`},${`member${i}@example.test`},${"developer"})`));
    expect(members.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(members.filter(r => r.status === "rejected" && String(r.reason).includes("capacity"))).toHaveLength(9);
    await sql`UPDATE organization_billing SET state=${sql.json({status:"active",capacity:2})} WHERE org_id=${orgId}`;
    const [owner] = await sql`SELECT id FROM people WHERE org_id=${orgId}`;
    const invites = await Promise.allSettled(Array.from({length:8},(_,i) => sql`INSERT INTO organization_invites(org_id,email,role,token_hash,invited_by,expires_at) VALUES (${orgId},${`invite${i}@example.test`},${"developer"},${randomUUID()},${owner.id},${new Date(Date.now()+86400000)})`));
    expect(invites.filter(r => r.status === "fulfilled")).toHaveLength(1);
    expect(invites.filter(r => r.status === "rejected" && String(r.reason).includes("capacity"))).toHaveLength(7);
  });
});
