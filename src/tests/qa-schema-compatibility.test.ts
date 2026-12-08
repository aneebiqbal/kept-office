import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { readFileSync } from "node:fs";
import {
  beforeAll,
  beforeEach,
  afterAll,
  describe,
  it,
  expect,
  vi,
} from "vitest";
const state = vi.hoisted(() => ({ db: null as unknown }));
vi.mock("@/infrastructure/db", () => ({ getDb: () => state.db }));
import { PostgresQATaskRepository } from "@/infrastructure/repositories/postgres/qa-task";
const migration = readFileSync("drizzle/021_qa_reason_not_started.sql", "utf8");
const org = "10000000-0000-0000-0000-000000000001";
const id = "10000000-0000-0000-0000-000000000002";
let pg: PGlite;
describe("QA compatibility with older production schemas", () => {
  beforeAll(async () => {
    pg = new PGlite();
    await pg.exec(`CREATE ROLE kept_app;
      CREATE TABLE qa_tasks (
        id uuid PRIMARY KEY, org_id uuid NOT NULL, project_id uuid NOT NULL,
        source_task_id uuid NOT NULL, created_by uuid NOT NULL, assigned_to uuid NOT NULL,
        message text NOT NULL, status text NOT NULL DEFAULT 'pending',
        deadline_at timestamptz, started_at timestamptz, passed_at timestamptz,
        changes_requested_at timestamptz, completed_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE qa_tasks ENABLE ROW LEVEL SECURITY;
      ALTER TABLE qa_tasks FORCE ROW LEVEL SECURITY;
      CREATE POLICY qa_read ON qa_tasks FOR SELECT USING(org_id=nullif(current_setting('app.current_org_id',true),'')::uuid);
      GRANT SELECT,UPDATE ON qa_tasks TO kept_app;`);
    state.db = drizzle(pg);
  }, 30000);
  beforeEach(async () => {
    await pg.exec(
      "TRUNCATE qa_tasks; ALTER TABLE qa_tasks DROP COLUMN IF EXISTS reason_not_started;",
    );
    await pg.query(
      `INSERT INTO qa_tasks(id,org_id,project_id,source_task_id,created_by,assigned_to,message,status)
      VALUES($1,$2,$1,$1,$1,$1,'Review the submitted work','pending')`,
      [id, org],
    );
  });
  afterAll(async () => {
    await pg?.close();
  });
  it("reproduces the failing dashboard query and restores it without changing existing QA work", async () => {
    const repository = new PostgresQATaskRepository();
    await expect(repository.getByOrg(org)).rejects.toThrow();
    const before = (await pg.query("SELECT * FROM qa_tasks")).rows;
    await pg.exec(migration);
    expect(await repository.getByOrg(org)).toMatchObject([
      {
        id,
        orgId: org,
        message: "Review the submitted work",
        status: "pending",
        reasonNotStarted: null,
      },
    ]);
    const after = (
      await pg.query<Record<string, unknown>>("SELECT * FROM qa_tasks")
    ).rows.map((row) => {
      const copy = { ...row };
      delete copy.reason_not_started;
      return copy;
    });
    expect(after).toEqual(before);
  });
  it("is repeat-safe and preserves row security, policies and table grants", async () => {
    const security = async () => ({
      relation: (
        await pg.query(
          "SELECT relrowsecurity,relforcerowsecurity,relacl::text FROM pg_class WHERE oid='qa_tasks'::regclass",
        )
      ).rows,
      policies: (
        await pg.query(
          "SELECT policyname,cmd,qual FROM pg_policies WHERE tablename='qa_tasks'",
        )
      ).rows,
    });
    const before = await security();
    await pg.exec(migration);
    await pg.exec(migration);
    expect(await security()).toEqual(before);
    expect(await new PostgresQATaskRepository().getByOrg(org)).toHaveLength(1);
  });
  it("supports recording and reading a reason after the upgrade", async () => {
    await pg.exec(migration);
    const repository = new PostgresQATaskRepository();
    await repository.updateReason(id, "Waiting for a test environment");
    expect(await repository.getById(id)).toMatchObject({
      id,
      status: "pending",
      reasonNotStarted: "Waiting for a test environment",
    });
  });
});
