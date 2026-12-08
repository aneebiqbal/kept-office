import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { billingRecoveryPath } from "@/domain/billing/access-paths";

const SESSION_COOKIE_NAME = "kept_session";
const PUBLIC_PATHS = [
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/pricing",
  // Recipients must be able to open invitations before signing in. Acceptance
  // still validates their authenticated Neon identity server-side.
  "/invite",
  "/auth/accept-invitation",
  "/api/auth",
  "/api/health",
  // File-convention metadata routes (no file extension, so the matcher
  // below does not exclude them).
  "/opengraph-image",
  "/twitter-image",
  "/apple-icon",
];

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "X-XSS-Protection": "1; mode=block",
};

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // The marketing landing page and the public documentation are open to
  // everyone; everything else follows auth rules.
  const isPublicDocs = pathname === "/docs" || pathname.startsWith("/docs/");

  if (
    pathname === "/api/webhooks/stripe" ||
    // GitHub webhooks are authenticated by their own HMAC signature, not a
    // session cookie, so they must reach the webhook route.
    pathname === "/api/webhooks/github" ||
    pathname === "/" ||
    isPublicDocs ||
    PUBLIC_PATHS.some((p) => pathname.startsWith(p))
  ) {
    const response = NextResponse.next();
    applySecurityHeaders(response);
    return response;
  }

  const session = request.cookies.get(SESSION_COOKIE_NAME)?.value;

  if (!session) {
    if (pathname.startsWith("/api/")) {
      const response = NextResponse.json(
        { error: "Unauthorized" },
        { status: 401 },
      );
      applySecurityHeaders(response);
      return response;
    }
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname + request.nextUrl.search);
    const response = NextResponse.redirect(loginUrl);
    applySecurityHeaders(response);
    return response;
  }

  if (!billingRecoveryPath(pathname)) {
    try {
      const { getAuthUserFromSession } = await import("@/lib/auth/session");
      const user = await getAuthUserFromSession(session);
      if (user) {
        const { billingService } = await import("@/infrastructure/billing");
        if (await billingService().requiresPayment(user.organization.id)) {
          const blocked = pathname.startsWith("/api/")
            ? NextResponse.json(
                {
                  error:
                    "Your organization's trial has ended or its subscription needs payment. Ask an owner or CEO to open billing.",
                  code: "SUBSCRIPTION_REQUIRED",
                },
                { status: 402 },
              )
            : NextResponse.redirect(new URL("/billing-required", request.url));
          applySecurityHeaders(blocked);
          return blocked;
        }
      }
    } catch (error) {
      const { isBillingSchemaMissing } =
        await import("@/infrastructure/billing/setup-error");
      // Old installations without migration 019 remain available; organization
      // creation itself requires that migration and cannot create an untracked trial.
      if (!isBillingSchemaMissing(error)) {
        console.error("Workspace billing access check failed", error);
        return NextResponse.json(
          { error: "Workspace access could not be verified. Please retry." },
          { status: 503 },
        );
      }
    }
  }
  const response = NextResponse.next();
  applySecurityHeaders(response);
  return response;
}

function applySecurityHeaders(response: NextResponse) {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};
