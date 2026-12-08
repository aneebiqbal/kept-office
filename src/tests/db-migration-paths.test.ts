import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  BASELINE_FILES,
  FORWARD_MIGRATIONS,
  migrationId,
} from "../../scripts/db-init";

describe("database migration registration", () => {
  it("resolves every baseline and forward migration file from the repo root", () => {
    for (const file of [...BASELINE_FILES, ...FORWARD_MIGRATIONS]) {
      expect(existsSync(file), `${file} should exist`).toBe(true);
    }
  });

  it("derives stable numeric migration ids from paths", () => {
    expect(migrationId("drizzle/019_organization_billing.sql")).toBe("019");
    expect(migrationId("drizzle/027_import_target_project_no_delete.sql")).toBe("027");
  });

  it("registers the forward migrations in order", () => {
    const ids = FORWARD_MIGRATIONS.map(migrationId);
    expect(ids).toEqual(["019", "020", "021", "022", "023", "024", "025", "026", "027", "028", "029", "030"]);
  });
});
