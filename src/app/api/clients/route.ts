import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { runInTransaction } from "@/infrastructure/db/transaction";
import { sql } from "drizzle-orm";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";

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

      return await runInTransaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.current_org_id', ${orgId}, true)`);
        const clientsList = await repositories.clients.getByOrgId(orgId, tx);

        return NextResponse.json({
          clients: clientsList.map((c) => ({
            id: c.id,
            name: c.name,
            contactName: c.contactName,
            email: c.email,
          })),
        });
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to fetch clients" },
        { status: 500 },
      );
    }
  });
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      if (!can(authUser.person, "client:manage")) {
        return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
      }

      const body = await request.json();
      const { name, contactName, email, technicalLevel } = body;

      if (!name || !contactName) {
        return NextResponse.json({ error: "Name and contact name are required" }, { status: 400 });
      }

      const { repositories } = container;

      return await runInTransaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.current_org_id', ${orgId}, true)`);
        const client = await repositories.clients.create({
          orgId,
          name,
          contactName,
          email: email ?? null,
          technicalLevel: technicalLevel ?? "moderate",
        }, tx);

        return NextResponse.json({ client }, { status: 201 });
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to create client" },
        { status: 500 },
      );
    }
  });
}
