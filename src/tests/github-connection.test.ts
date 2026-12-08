import { afterEach, describe, expect, it } from "vitest";
import {
  createConnectionState,
  githubAppInstallUrl,
  verifyConnectionState,
} from "@/application/github/connection-service";
import { filterIngestFiles, shouldIgnorePath } from "@/lib/ingest/ignore-rules";

const SECRET = "whsec-test-secret";

afterEach(() => {
  delete process.env.GITHUB_WEBHOOK_SECRET;
  delete process.env.GITHUB_APP_SLUG;
});

describe("GitHub connection state", () => {
  it("round-trips a signed, project-scoped state", () => {
    process.env.GITHUB_WEBHOOK_SECRET = SECRET;
    const state = createConnectionState("org-1", "project-1", "user-1");
    const verified = verifyConnectionState(state);
    expect(verified).toMatchObject({ orgId: "org-1", projectId: "project-1", userId: "user-1" });
  });

  it("rejects a tampered state", () => {
    process.env.GITHUB_WEBHOOK_SECRET = SECRET;
    const state = createConnectionState("org-1", "project-1", "user-1");
    const tampered = `${state}x`;
    expect(verifyConnectionState(tampered)).toBeNull();
  });

  it("rejects a state signed with a different secret", () => {
    process.env.GITHUB_WEBHOOK_SECRET = SECRET;
    const state = createConnectionState("org-1", "project-1", "user-1");
    process.env.GITHUB_WEBHOOK_SECRET = "different";
    expect(verifyConnectionState(state)).toBeNull();
  });

  it("builds an installation URL with the configured slug", () => {
    process.env.GITHUB_APP_SLUG = "kept-dev-integration";
    expect(githubAppInstallUrl("state-value")).toContain(
      "/apps/kept-dev-integration/installations/new?state=state-value",
    );
  });
});

describe("ingest ignore rules", () => {
  it("ignores dependency, generated and binary paths", () => {
    expect(shouldIgnorePath("src/index.ts")).toBe(false);
    expect(shouldIgnorePath("node_modules/pkg/index.js")).toBe(true);
    expect(shouldIgnorePath(".next/cache.json")).toBe(true);
    expect(shouldIgnorePath("dist/bundle.js")).toBe(true);
    expect(shouldIgnorePath("package-lock.json")).toBe(true);
    expect(shouldIgnorePath("assets/logo.png")).toBe(true);
  });

  it("filters files while respecting count and size limits", () => {
    const { kept, ignored } = filterIngestFiles([
      { path: "src/a.ts", text: "export const a = 1;" },
      { path: "node_modules/b.ts", text: "export const b = 1;" },
      { path: "src/c.ts", text: "x".repeat(10) },
    ], { maxFiles: 1, maxFileSize: 1000 });

    expect(kept.map((file) => file.path)).toEqual(["src/a.ts"]);
    expect(ignored).toContain("node_modules/b.ts");
    expect(ignored).toContain("src/c.ts");
  });
});
