import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

/**
 * Guards against the failure mode where a tenant table ships with RLS enabled
 * but no policies: every write from the app role then fails with
 * "new row violates row-level security policy", which used to surface as an
 * opaque connection failure for `project_integrations`.
 */

function readSql(path: string): string {
  return readFileSync(`${process.cwd()}/${path}`, "utf8");
}

function orgTableList(sql: string): string[] {
  const match = sql.match(/org_tables\s+text\[\]\s*:=\s*ARRAY\[([\s\S]*?)\];/);
  if (!match) return [];
  return [...match[1].matchAll(/'([^']+)'/g)].map((entry) => entry[1]);
}

describe("RLS policy coverage", () => {
  const localSecurity = readSql("db/dev/0001_local_security.sql");

  it("lists project_integrations among the org-scoped tenant tables", () => {
    expect(orgTableList(localSecurity)).toContain("project_integrations");
  });

  it("creates read, insert, update and delete policies for every org-scoped table", () => {
    for (const suffix of ["_read", "_insert", "_update", "_delete"]) {
      expect(localSecurity).toContain(`t || '${suffix}'`);
    }
  });

  it("declares explicit project_integrations policies in the forward RLS script", () => {
    const rlsPolicies = readSql("drizzle/rls_policies.sql");
    expect(rlsPolicies).toContain("CREATE POLICY project_integrations_read");
    expect(rlsPolicies).toContain("CREATE POLICY project_integrations_insert");
    expect(rlsPolicies).toContain("CREATE POLICY project_integrations_update");
  });

  it("gives the GitHub integration tables their own RLS policies in migration 030", () => {
    const migration = readSql("drizzle/030_github_knowledge.sql");
    for (const table of ["github_installations", "github_sync_jobs"]) {
      for (const suffix of ["_read", "_insert", "_update", "_delete"]) {
        expect(migration).toContain(`CREATE POLICY "${table}${suffix}" ON "${table}"`);
      }
    }
  });
});
