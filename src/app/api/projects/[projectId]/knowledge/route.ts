import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { runInTransaction } from "@/infrastructure/db/transaction";
import { sql } from "drizzle-orm";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { normalizeKnowledgeTopic } from "@/domain/knowledge/knowledge";

const MAX_CONTENT_LENGTH = 20000;
const MAX_TAGS = 10;
const MAX_TAG_LENGTH = 40;

function sanitizeTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const tags: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const tag = item.trim();
    if (!tag || tag.length > MAX_TAG_LENGTH) continue;
    if (!tags.includes(tag)) tags.push(tag);
    if (tags.length >= MAX_TAGS) break;
  }
  return tags;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { projectId } = await params;

      if (!can(authUser.person, "project:edit")) {
        return NextResponse.json({ error: "Forbidden: Admin only" }, { status: 403 });
      }

      const body = await request.json();
      const content = String(body.content ?? "").trim();
      const topic = String(body.topic ?? "").trim() || "notes";
      const tags = sanitizeTags(body.tags);

      if (!content) {
        return NextResponse.json({ error: "Knowledge content is required" }, { status: 400 });
      }
      if (content.length > MAX_CONTENT_LENGTH) {
        return NextResponse.json(
          { error: `Knowledge content is too long (max ${MAX_CONTENT_LENGTH} characters)` },
          { status: 400 },
        );
      }

      const { repositories } = container;

      return await runInTransaction(async (tx) => {
        await tx.execute(sql`SELECT set_config('app.current_org_id', ${orgId}, true)`);
        const project = await repositories.projects.getById(projectId, tx);
        if (!project || project.orgId !== orgId) {
          return NextResponse.json({ error: "Project not found" }, { status: 404 });
        }

        const entry = await repositories.knowledge.create({
          orgId,
          projectId,
          importId: null,
          topic: normalizeKnowledgeTopic(topic),
          content,
          sourceFile: null,
          tags,
        }, tx);

        return NextResponse.json({ entry }, { status: 201 });
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to add knowledge" },
        { status: 500 },
      );
    }
  });
}
