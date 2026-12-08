import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isMockSessionConfigured,
  signMockSession,
  verifyMockSession,
} from "@/lib/auth/mock-session";
import { decodeSessionCookie } from "@/lib/auth/session";
import { isMockAuthAllowed } from "@/lib/auth/provider";

const PERSON = {
  id: "a0000000-0000-0000-0000-000000000011",
  email: "aneb@kept.app",
  name: "Aneb",
};

describe("signed mock sessions", () => {
  const ORIGINAL_SECRET = process.env.MOCK_AUTH_SECRET;

  afterEach(() => {
    if (ORIGINAL_SECRET === undefined) delete process.env.MOCK_AUTH_SECRET;
    else process.env.MOCK_AUTH_SECRET = ORIGINAL_SECRET;
  });

  it("rejects an unsigned mock cookie (impersonation attempt)", () => {
    process.env.MOCK_AUTH_SECRET = "test-secret";
    expect(
      verifyMockSession("mock-a0000000-0000-0000-0000-000000000011"),
    ).toBeNull();
    expect(
      decodeSessionCookie("mock-a0000000-0000-0000-0000-000000000011"),
    ).toBeNull();
  });

  it("verifies a cookie signed by the mock sign-in route", () => {
    process.env.MOCK_AUTH_SECRET = "test-secret";
    expect(isMockSessionConfigured()).toBe(true);
    const token = signMockSession(PERSON);
    expect(token).toBeTruthy();
    expect(verifyMockSession(token)).toEqual(PERSON);
  });

  it("rejects a tampered signature", () => {
    process.env.MOCK_AUTH_SECRET = "test-secret";
    const token = signMockSession(PERSON)!;
    const payload = token.split(".")[0];
    expect(verifyMockSession(`${payload}.deadbeef`)).toBeNull();
    expect(verifyMockSession(`${payload}.`)).toBeNull();
  });

  it("disables mock sessions when no secret is available", () => {
    delete process.env.MOCK_AUTH_SECRET;
    delete process.env.DATABASE_URL_OWNER;
    delete process.env.DATABASE_URL_UNPOOLED;
    expect(isMockSessionConfigured()).toBe(false);
    expect(signMockSession(PERSON)).toBeNull();
    expect(verifyMockSession("anything.at-all")).toBeNull();
  });
});

describe("mock auth environment gate", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows mock auth outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(isMockAuthAllowed()).toBe(true);
  });

  it("denies mock auth in production without the explicit dev marker", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOW_DEV_DB", "");
    expect(isMockAuthAllowed()).toBe(false);
  });

  it("allows mock auth in production only when ALLOW_DEV_DB=1 (QA)", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOW_DEV_DB", "1");
    expect(isMockAuthAllowed()).toBe(true);
  });
});
