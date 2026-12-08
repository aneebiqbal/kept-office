import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";

export async function GET() {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { repositories } = container;

      const people = await repositories.people.getByOrgId(orgId);

      return NextResponse.json({
        people: people
          .filter((p) => p.active)
          .map((p) => ({
            id: p.id,
            name: p.name,
            email: p.email,
            role: p.role,
          })),
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to fetch people" },
        { status: 500 },
      );
    }
  });
}
