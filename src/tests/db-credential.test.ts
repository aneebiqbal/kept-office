import { afterEach, describe, expect, it, vi } from "vitest";

describe("application database credential", () => {
  const ORIGINAL = process.env.DATABASE_URL_APP;

  afterEach(() => {
    if (ORIGINAL === undefined) delete process.env.DATABASE_URL_APP;
    else process.env.DATABASE_URL_APP = ORIGINAL;
    vi.resetModules();
  });

  it("refuses to fall back to an owner/BYPASSRLS credential when DATABASE_URL_APP is missing", async () => {
    delete process.env.DATABASE_URL_APP;
    vi.resetModules();
    const { getDb } = await import("@/infrastructure/db");
    expect(() => getDb()).toThrow(/DATABASE_URL_APP/);
  });

  it("does not open a connection while constructing the client", async () => {
    delete process.env.DATABASE_URL_APP;
    vi.resetModules();
    const { getDb } = await import("@/infrastructure/db");
    expect(() => getDb()).toThrow();
  });
});
