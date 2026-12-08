import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { runInTransaction } from "@/infrastructure/db/transaction";
import { sql } from "drizzle-orm";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { canSeeProject, seesAllOrgProjects } from "@/application/project-visibility";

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
      const body = await request.json();
      const { projectId, text, direction, channel, inboundMessageId, draftId } = body as {
        projectId?: string;
        text?: string;
        direction?: "inbound" | "outbound";
        channel?: "email" | "slack" | "github";
        inboundMessageId?: string;
        draftId?: string;
      };

      if (!projectId || !text?.trim()) {
        return NextResponse.json({ error: "Project and message text are required" }, { status: 400 });
      }

      const { repositories } = container;

      // Prevent accidental duplicate submissions before doing any work.
      if (direction === "outbound" && draftId) {
        const existingDraft = await repositories.messages.getReplyDraft(draftId);
        if (!existingDraft || existingDraft.orgId !== orgId) {
          return NextResponse.json({ error: "Draft not found" }, { status: 404 });
        }
        if (existingDraft.status === "sent" || existingDraft.sentMessageId) {
          return NextResponse.json(
            { error: "This draft has already been recorded as sent" },
            { status: 409 },
          );
        }
      }

      const canManage = seesAllOrgProjects(authUser.person);
      if (!canManage) {
        const preProject = await repositories.projects.getById(projectId);
        if (preProject && preProject.orgId === orgId) {
          const hasAccess = await canSeeProject(repositories, {
            id: authUser.person.id,
            role: authUser.person.role,
            orgId,
          }, preProject);
          if (!hasAccess) {
            return NextResponse.json({ error: "Project not found or you don't have access" }, { status: 404 });
          }
        }
      }

      return await runInTransaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.current_org_id', ${orgId}, true)`);
        const project = await repositories.projects.getById(projectId, tx);
        if (!project || project.orgId !== orgId) {
          return NextResponse.json({ error: "Project not found or you don't have access" }, { status: 404 });
        }

        const message = await repositories.messages.create({
          orgId,
          projectId,
          clientId: project.clientId,
          direction: direction === "outbound" ? "outbound" : "inbound",
          channel: channel ?? "email",
          text: text.trim(),
          sentBy: authUser.person.id,
          inboundMessageId: inboundMessageId ?? null,
          occurredAt: new Date(),
        }, tx);

        const isOutbound = direction === "outbound";

        // Recording an externally sent reply: link it to the draft and mark the
        // draft as sent. Kept does not send to the external channel itself.
        if (isOutbound && draftId) {
          const draft = await repositories.messages.getReplyDraft(draftId);
          if (!draft || draft.orgId !== orgId) {
            throw new Error("Draft not found");
          }
          if (draft.status === "sent" || draft.sentMessageId) {
            throw new Error("This draft has already been recorded as sent");
          }
          await repositories.messages.updateReplyDraft(draft.id, {
            status: "sent",
            finalText: message.text,
            sentMessageId: message.id,
          });
        }
        await repositories.events.create({
          orgId,
          projectId,
          actorId: authUser.person.id,
          eventType: isOutbound ? "CLIENT_REPLY_SENT" : "CLIENT_MESSAGE_RECEIVED",
          payload: { messageId: message.id, direction: message.direction },
        }, tx);

        return NextResponse.json({ message }, { status: 201 });
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to save message" },
        { status: 500 },
      );
    }
  });
}
