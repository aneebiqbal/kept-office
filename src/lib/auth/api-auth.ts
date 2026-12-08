import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAuthUserFromSession } from "@/lib/auth/session";

export interface AuthenticatedContext {
  authUserId: string;
  person: {
    id: string;
    orgId: string;
    name: string;
    email: string;
    role: string;
    active: boolean;
  };
  organization: {
    id: string;
    name: string;
    timezone: string;
  };
}

type ApiHandler<T> = (ctx: AuthenticatedContext, request: Request) => Promise<T>;

export async function withAuth<T>(
  request: Request,
  handler: ApiHandler<T>,
): Promise<Response> {
  try {
    const cookieStore = await cookies();
    const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

    if (!authUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const context: AuthenticatedContext = {
      authUserId: authUser.authUserId,
      person: authUser.person,
      organization: authUser.organization,
    };

    const result = await handler(context, request);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
}

export function requireAdmin(context: AuthenticatedContext): Response | null {
  if (context.person.role !== "admin" && context.person.role !== "ceo") {
    return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
  }
  return null;
}
