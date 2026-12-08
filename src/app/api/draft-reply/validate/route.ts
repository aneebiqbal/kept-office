import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { canSeeProject, seesAllOrgProjects } from "@/application/project-visibility";
import { can } from "@/application/authorization";
import { classifyMessageLocal } from "@/application/message-classifier";
import { analyzeClientMessage } from "@/ai/message-analyzer";
import { validateCoverage } from "@/ai/coverage-validator";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!can(authUser.person, "ai:use")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { repositories, aiService } = container;
      const body = await request.json();
      const { projectId, inboundMessage, finalText } = body;

      if (!projectId || !finalText?.trim()) {
        return NextResponse.json({ error: "Project ID and final text are required" }, { status: 400 });
      }

      const project = await repositories.projects.getById(projectId);
      if (!project || project.orgId !== orgId) {
        return NextResponse.json({ error: "Project not found or you don't have access" }, { status: 404 });
      }

      const canManage = seesAllOrgProjects(authUser.person);
      if (!canManage) {
        const hasAccess = await canSeeProject(repositories, {
          id: authUser.person.id,
          role: authUser.person.role,
          orgId,
        }, project);
        if (!hasAccess) {
          return NextResponse.json({ error: "Project not found or you don't have access" }, { status: 404 });
        }
      }

      // Re-analyze the original message to get coverage items
      const classification = classifyMessageLocal(inboundMessage ?? "");
      const analysis = analyzeClientMessage(inboundMessage ?? "", classification.messageType);

      // Re-run coverage validation against final text
      const coverage = validateCoverage(finalText.trim(), analysis.items);

      // Re-run claim safety against final text
      let flags: Array<{ claim: string; class: string; evidenceFound: boolean; evidenceRefs: string[] }> = [];
      if (classification.requiresClaimCheck) {
        try {
          const facts = await repositories.projects.getFacts(projectId);
          const safetyResult = await aiService.checkClaimSafety({
            draftText: finalText.trim(),
            projectFacts: facts.map((f) => f.fact),
          });
          flags = safetyResult.flags;
        } catch {
          flags = [];
        }
      }

      // Re-run commitment extraction against final text
      let candidateCommitments: Array<{ text: string; dueAt: string | null; sourcePhrase: string }> = [];
      try {
        const commitmentResult = await aiService.extractCommitments({
          replyText: finalText.trim(),
          projectName: project.name,
        });
        candidateCommitments = commitmentResult.commitments
          .filter((c) => c.text.trim().length > 0)
          .map((c) => ({
            text: c.text,
            dueAt: c.dueAt,
            sourcePhrase: c.sourcePhrase,
          }));
      } catch {
        candidateCommitments = [];
      }

      return NextResponse.json({
        coverage: {
          score: coverage.score,
          isComplete: coverage.isComplete,
          totalItems: analysis.items.filter((i) => i.mustAddress).length,
          coveredItems: coverage.covered.length,
          missingItems: analysis.items.filter((i) => coverage.missing.includes(i.id)).map((i) => i.text),
        },
        claimFlags: flags,
        candidateCommitments,
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to validate draft" },
        { status: 500 },
      );
    }
  });
}
