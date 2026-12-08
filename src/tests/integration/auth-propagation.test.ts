import { describe, it, expect, beforeAll } from "vitest";
import { getDb } from "@/infrastructure/db";
import { people } from "@/infrastructure/db/schema";
import { eq } from "drizzle-orm";
import { config } from "dotenv";

config({ path: ".env" });
config({ path: ".env.local" });

// Requires a deployed environment with email/password auth seeded.
const isIntegrationEnabled = process.env.RUN_INTEGRATION_TESTS === "true" && !!process.env.AUTH_INTEGRATION_URL;
const BASE_URL = process.env.AUTH_INTEGRATION_URL!;
const PASS = "Kept123!";

async function getSessionCookie(email: string): Promise<string> {
  const res = await fetch(`${BASE_URL}/api/auth/signin`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE_URL },
    body: JSON.stringify({ email, password: PASS }),
  });
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) throw new Error(`Failed to get cookie for ${email}`);
  return setCookie.split(";")[0];
}

describe.skipIf(!isIntegrationEnabled)("Auth Propagation + Role Authorization", () => {
  let adminCookie: string;
  let devCookie: string;
  let clientId: string;

  beforeAll(async () => {
    adminCookie = await getSessionCookie("aneeb@kept.app");
    devCookie = await getSessionCookie("hassan@kept.app");
  });

  describe("Session cookie propagation", () => {
  it("all API routes receive session context via cookie", async () => {
      // Admin can access clients list
      const res = await fetch(`${BASE_URL}/api/clients`, {
        headers: { Cookie: adminCookie },
      });
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(Array.isArray(data.clients)).toBe(true);
    });

    it("unauthenticated requests are rejected with 401", async () => {
      const res = await fetch(`${BASE_URL}/api/clients`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "X", contactName: "Y" }),
      });
      expect(res.status).toBe(401);
    });
  });

  describe("Admin authorization (HTTP 201)", () => {
    it("admin can create client", async () => {
      const res = await fetch(`${BASE_URL}/api/clients`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({ name: `Auth Test ${Date.now()}`, contactName: "Test" }),
      });
      expect(res.status).toBe(201);
      const data = await res.json();
      clientId = data.client.id;
    });

    it("admin can create project", async () => {
      const res = await fetch(`${BASE_URL}/api/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: adminCookie },
        body: JSON.stringify({
          name: `Auth Project ${Date.now()}`,
          clientId: clientId || "b0000000-0000-0000-0000-000000000001",
        }),
      });
      expect(res.status).toBe(201);
    });
  });

  describe("Developer authorization (HTTP 403)", () => {
    it("developer cannot create client", async () => {
      const res = await fetch(`${BASE_URL}/api/clients`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: devCookie },
        body: JSON.stringify({ name: "Dev Client", contactName: "Dev" }),
      });
      expect(res.status).toBe(403);
    });

    it("developer cannot create project", async () => {
      const res = await fetch(`${BASE_URL}/api/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: devCookie },
        body: JSON.stringify({
          name: "Dev Project",
          clientId: "b0000000-0000-0000-0000-000000000001",
        }),
      });
      expect(res.status).toBe(403);
    });

    it("developer cannot access people page", async () => {
      const res = await fetch(`${BASE_URL}/people`, {
        headers: { Cookie: devCookie },
      });
      // Should return 200 but with null content (no data)
      const text = await res.text();
      // Developer should not see admin names in people list
      expect(text).not.toContain("Aneeb");
      expect(text).not.toContain("NajiUllah");
    });

    it("developer can create checkpoint", async () => {
      const db = getDb();
      const devRows = await db.select().from(people).where(eq(people.email, "hassan@kept.app")).limit(1);
      if (devRows.length === 0) return;

      const res = await fetch(`${BASE_URL}/api/checkpoints`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: devCookie },
        body: JSON.stringify({
          responsibilityId: "d0000000-0000-0000-0000-000000000003",
          choice: "progress",
          note: "Auth propagation test",
        }),
      });
      // 200 (success) or 409 (duplicate) are both acceptable
      expect([200, 409]).toContain(res.status);
    });
  });
});
