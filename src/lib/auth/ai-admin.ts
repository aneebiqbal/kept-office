import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAuthUserFromSession, type AuthUser } from "@/lib/auth/session";
import { can } from "@/application/authorization";

/**
 * Guard for organisation AI management endpoints. Requires a verified session,
 * the `ai:manage` permission, and that the URL organisation matches the
 * session organisation. Client-supplied organisation ids are never trusted.
 */
export async function requireAiAdmin(
  _request: Request,
  params: Promise<{ orgId: string }>,
): Promise<NextResponse | { authUser: AuthUser; orgId: string }> {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!can(authUser.person, "ai:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { orgId } = await params;
  if (orgId !== authUser.organization.id) {
    return NextResponse.json({ error: "Organization not found" }, { status: 404 });
  }

  return { authUser, orgId: authUser.organization.id };
}
