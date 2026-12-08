import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { isManager } from "@/application/authorization";
import { getEnv, resetEnvCache } from "@/lib/env";

export async function GET() {
  // Always read fresh env for health checks — cache may be stale after config changes
  resetEnvCache();
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isManager(authUser.person)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;
  const env = getEnv();

  return withContainer(() => sessionCookie, orgId, async (container) => {
    const checks: Array<{ name: string; status: "ok" | "error" | "not_configured"; detail: string }> = [];

    // Database
    try {
      const { repositories } = container;
      await repositories.organizations.getById(orgId);
      checks.push({ name: "Database", status: "ok", detail: "Connected" });
    } catch {
      checks.push({ name: "Database", status: "error", detail: "Connection failed" });
    }

    // Auth
    try {
      const authProvider = env.AUTH_PROVIDER;
      if (authProvider === "neon") {
        checks.push({ name: "Auth", status: "ok", detail: "Neon Auth configured" });

      } else {
        checks.push({ name: "Auth", status: "ok", detail: "Mock auth (development)" });
      }
    } catch {
      checks.push({ name: "Auth", status: "error", detail: "Configuration error" });
    }

    // Storage
    if (env.NEON_STORAGE_URL) {
      checks.push({ name: "Storage", status: "ok", detail: "Neon Storage configured" });
    } else {
      checks.push({ name: "Storage", status: "not_configured", detail: "No storage URL" });
    }

    // GitHub
    if (env.GITHUB_APP_ID && env.GITHUB_WEBHOOK_SECRET) {
      checks.push({ name: "GitHub", status: "ok", detail: "App configured" });
    } else {
      checks.push({ name: "GitHub", status: "not_configured", detail: "No GitHub App" });
    }

    const allOk = checks.every((c) => c.status === "ok" || c.status === "not_configured");
    const hasErrors = checks.some((c) => c.status === "error");

    return NextResponse.json({
      overall: hasErrors ? "degraded" : allOk ? "healthy" : "partial",
      checks,
    });
  });
}
