import { eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { runInTransaction } from "@/infrastructure/db/transaction";
import { clients } from "@/infrastructure/db/schema";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";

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
      if (!can(authUser.person, "project:create")) {
        return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
      }

      const body = await request.json();
      const { name, description, clientId, newClient, facts, contributorIds } = body;
      const ownerId = body.ownerId ?? body.primaryOwnerId ?? null;

      if (!name || name.trim().length === 0) {
        return NextResponse.json({ error: "Project name is required" }, { status: 400 });
      }

      if (!clientId && !newClient) {
        return NextResponse.json({ error: "Client is required" }, { status: 400 });
      }

      const { repositories } = container;

      return await runInTransaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.current_org_id', ${orgId}, true)`);

        let finalClientId = clientId;

        if (!finalClientId && newClient) {
          const client = await repositories.clients.create({
            orgId,
            name: newClient.name,
            contactName: newClient.contactName,
            email: newClient.email ?? null,
          }, tx);
          finalClientId = client.id;
        }

        const clientRows = await tx.select().from(clients).where(eq(clients.id, finalClientId)).limit(1);
        const client = clientRows[0];
        if (!client || client.orgId !== orgId) {
          throw new Error("Invalid client");
        }

        const baseSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project";
        let slug = baseSlug;
        let suffix = 2;
        while (await repositories.projects.getBySlug(orgId, slug, tx)) {
          slug = `${baseSlug}-${suffix}`;
          suffix += 1;
        }

        const project = await repositories.projects.create({
          orgId,
          clientId: finalClientId,
          name: name.trim(),
          slug,
          description: description ?? null,
          status: "active",
          createdFromLead: false,
          primaryOwnerId: ownerId ?? null,
        }, tx);
        const projectId = project.id;

        const validFacts = (facts ?? []).filter((f: string) => f.trim().length > 0);
        for (const fact of validFacts) {
          await repositories.projects.addFact({
            orgId,
            projectId,
            factType: "context",
            fact: fact.trim(),
            source: "manual",
            addedBy: authUser.person.id,
          }, tx);
        }

        // Project ownership is separate from work: assigning a team never creates tasks
        if (ownerId) {
          await repositories.projectAssignments.upsert({
            orgId,
            projectId,
            personId: ownerId,
            role: "owner",
            assignedBy: authUser.person.id,
          }, tx);
        }
        const extras = new Set<string>(contributorIds ?? []);
        extras.add(authUser.person.id);
        for (const personId of extras) {
          if (personId === ownerId) continue;
          await repositories.projectAssignments.upsert({
            orgId,
            projectId,
            personId,
            role: "contributor",
            assignedBy: authUser.person.id,
          }, tx);
        }

        if (ownerId || (contributorIds ?? []).length > 0) {
          await repositories.events.create({
            orgId,
            projectId,
            taskId: null,
            actorId: authUser.person.id,
            eventType: "PROJECT_TEAM_ASSIGNED",
            payload: { ownerId: ownerId ?? null, contributors: contributorIds ?? [] },
          }, tx);
        }

        await repositories.events.create({
          orgId,
          projectId,
          taskId: null,
          actorId: authUser.person.id,
          eventType: "PROJECT_CREATED",
          payload: { name: name.trim(), clientId: finalClientId },
        }, tx);

        return NextResponse.json({ projectId, slug }, { status: 201 });
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create project";
      if (message === "Invalid client") {
        return NextResponse.json({ error: "Invalid client" }, { status: 403 });
      }
      return NextResponse.json({ error: message }, { status: 500 });
    }
  });
}
