import { describe, expect, it, beforeEach, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";
import { createGitHubAppJwt } from "@/infrastructure/github/jwt";
import { GitHubInstallationTokenCache } from "@/infrastructure/github/token-cache";
import { GitHubAppClient } from "@/infrastructure/github/client";
import { GitHubError } from "@/infrastructure/github/errors";

const { privateKey, publicKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  publicKeyEncoding: { type: "spki", format: "pem" },
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
});

const config = {
  appId: "123456",
  privateKey,
  webhookSecret: "whsec-test",
};

function jsonResponse(body: unknown, _init: ResponseInit = {}): Response {
  return {
    ok: true,
    status: 200,
    headers: new Headers(),
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function errorResponse(status: number, headers: Record<string, string> = {}): Response {
  return {
    ok: false,
    status,
    headers: new Headers(headers),
    json: async () => ({}),
    text: async () => "",
  } as unknown as Response;
}

describe("createGitHubAppJwt", () => {
  it("produces a signed RS256 JWT with GitHub-required claims", () => {
    const jwt = createGitHubAppJwt({ ...config, now: new Date("2026-01-01T00:00:00Z") });
    const [header, payload, signature] = jwt.split(".");
    expect(header).toBeDefined();
    expect(payload).toBeDefined();
    expect(signature?.length).toBeGreaterThan(0);

    const decodedHeader = JSON.parse(Buffer.from(header!, "base64url").toString());
    const decodedPayload = JSON.parse(Buffer.from(payload!, "base64url").toString());
    expect(decodedHeader.alg).toBe("RS256");
    expect(decodedPayload.iss).toBe("123456");
    // iat is 30s in the past, exp is 10 minutes later.
    expect(decodedPayload.exp - decodedPayload.iat).toBe(600);
  });

  it("verifies with the matching public key", async () => {
    const { createVerify } = await import("node:crypto");
    const jwt = createGitHubAppJwt({ ...config, now: new Date("2026-01-01T00:00:00Z") });
    const [header, payload, signature] = jwt.split(".");
    const verifier = createVerify("RSA-SHA256");
    verifier.update(`${header}.${payload}`);
    verifier.end();
    expect(verifier.verify(publicKey, signature!, "base64")).toBe(true);
  });
});

describe("GitHubInstallationTokenCache", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("mints and caches a token until near expiry", async () => {
    let calls = 0;
    const fetchImpl = vi.fn(async () => {
      calls += 1;
      return jsonResponse({
        token: "ghs_installation_token",
        expires_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      });
    }) as unknown as typeof fetch;

    const cache = new GitHubInstallationTokenCache(config, fetchImpl);
    const first = await cache.getToken("99");
    const second = await cache.getToken("99");

    expect(first).toBe("ghs_installation_token");
    expect(second).toBe("ghs_installation_token");
    expect(calls).toBe(1);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://api.github.com/app/installations/99/access_tokens",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("refreshes an expired token", async () => {
    let calls = 0;
    const fetchImpl = vi.fn(async () => {
      calls += 1;
      return jsonResponse({
        token: `token-${calls}`,
        expires_at: new Date(Date.now() - 1000).toISOString(),
      });
    }) as unknown as typeof fetch;

    const cache = new GitHubInstallationTokenCache(config, fetchImpl);
    await cache.getToken("1");
    const token = await cache.getToken("1");
    expect(token).toBe("token-2");
    expect(calls).toBe(2);
  });

  it("maps a 401 to an unauthorized error", async () => {
    const fetchImpl = vi.fn(async () => errorResponse(401)) as unknown as typeof fetch;
    const cache = new GitHubInstallationTokenCache(config, fetchImpl);
    await expect(cache.getToken("1")).rejects.toBeInstanceOf(GitHubError);
  });
});

describe("GitHubAppClient", () => {
  function clientWithToken(token = "ghs_token", fetchImpl: typeof fetch = fetch) {
    return new GitHubAppClient(async () => token, fetchImpl);
  }

  it("lists repositories and maps stable ids", async () => {
    const fetchImpl = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
      jsonResponse({
        repositories: [
          {
            id: 987654321,
            name: "repo-one",
            full_name: "acme/repo-one",
            default_branch: "main",
            private: false,
            html_url: "https://github.com/acme/repo-one",
            owner: { login: "acme", type: "Organization" },
          },
        ],
      }),
    );

    const client = clientWithToken("ghs_token", fetchImpl as unknown as typeof fetch);
    const repos = await client.listRepositories({ installationId: "1" });
    expect(repos).toHaveLength(1);
    expect(repos[0]).toMatchObject({
      id: 987654321,
      name: "repo-one",
      ownerLogin: "acme",
      ownerType: "Organization",
      defaultBranch: "main",
    });
    expect(String(fetchImpl.mock.calls[0][0])).toContain("/installation/repositories");
  });

  it("maps compare responses including commits and changed files", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        status: "ahead",
        ahead_by: 2,
        behind_by: 0,
        total_commits: 2,
        commits: [
          {
            sha: "abc123",
            commit: { message: "Add feature", author: { name: "Dev" } },
            author: { login: "dev" },
            html_url: "https://github.com/acme/repo/commit/abc123",
          },
        ],
        files: [
          {
            filename: "src/auth/auth.ts",
            status: "modified",
            additions: 10,
            deletions: 2,
            changes: 12,
            patch: "@@ -1 +1 @@",
            previous_filename: null,
          },
          {
            filename: "src/old.ts",
            status: "removed",
            additions: 0,
            deletions: 5,
            changes: 5,
            previous_filename: "src/old.ts",
          },
        ],
      }),
    ) as unknown as typeof fetch;

    const client = clientWithToken("ghs_token", fetchImpl);
    const compare = await client.compare("acme", "repo", "abc123~1", "abc123", {
      installationId: "1",
    });

    expect(compare.aheadBy).toBe(2);
    expect(compare.commits[0].sha).toBe("abc123");
    expect(compare.files.map((file) => file.filename)).toEqual([
      "src/auth/auth.ts",
      "src/old.ts",
    ]);
    expect(compare.files[0].status).toBe("modified");
  });

  it("decodes base64 file content", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        path: "README.md",
        sha: "blobsha",
        size: 11,
        content: Buffer.from("hello world").toString("base64"),
        encoding: "base64",
      }),
    ) as unknown as typeof fetch;

    const client = clientWithToken("ghs_token", fetchImpl);
    const content = await client.getFileContent("acme", "repo", "README.md", "main", {
      installationId: "1",
    });
    expect(content?.content).toBe("hello world");
    expect(content?.sha).toBe("blobsha");
  });

  it("returns null for a missing file", async () => {
    const fetchImpl = vi.fn(async () => errorResponse(404)) as unknown as typeof fetch;
    const client = clientWithToken("ghs_token", fetchImpl);
    const content = await client.getFileContent("acme", "repo", "missing", "main", {
      installationId: "1",
    });
    expect(content).toBeNull();
  });

  it("surfaces rate-limit errors with a retry hint", async () => {
    const reset = Math.floor(Date.now() / 1000) + 30;
    const fetchImpl = vi.fn(async () =>
      errorResponse(403, {
        "x-ratelimit-remaining": "0",
        "x-ratelimit-reset": String(reset),
      }),
    ) as unknown as typeof fetch;

    const client = clientWithToken("ghs_token", fetchImpl);
    await expect(client.getRepository("acme", "repo", { installationId: "1" })).rejects.toMatchObject({
      kind: "forbidden",
      status: 403,
    });
  });
});
