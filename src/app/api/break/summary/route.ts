import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { isManager } from "@/application/authorization";

export async function GET() {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isManager(authUser.person)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    const allBreaks = await container.repositories.breakSessions.getActiveByOrg(orgId);
    const people = await container.repositories.people.getByOrgId(orgId);
    const peopleMap = new Map(people.map((p) => [p.id, p.name]));

    const summary = allBreaks.map((b) => ({
      personId: b.personId,
      personName: peopleMap.get(b.personId) ?? "Unknown",
      startedAt: b.startedAt.toISOString(),
    }));

    return NextResponse.json({ breaks: summary });
  });
}
