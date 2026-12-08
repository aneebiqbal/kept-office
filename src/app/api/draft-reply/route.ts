import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { canSeeProject, seesAllOrgProjects } from "@/application/project-visibility";
import { can } from "@/application/authorization";
import { classifyMessageLocal } from "@/application/message-classifier";
import { buildClientReplyContext } from "@/application/client-reply-context";
import { ProjectKnowledgeService } from "@/application/knowledge/project-knowledge-service";
import { analyzeClientMessage } from "@/ai/message-analyzer";
import { validateCoverage } from "@/ai/coverage-validator";
import { CLIENT_REPLY_PROMPT_VERSION } from "@/ai/prompts/client-reply-v7";
import type { ClaimFlagDraft } from "@/infrastructure/ai/contracts/ai";

const MAX_INSTRUCTIONS_LENGTH = 2000;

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
      const {
        projectId,
        inboundMessage,
        messageId,
        instructions,
      } = body as {
        projectId?: string;
        inboundMessage?: string;
        messageId?: string;
        instructions?: string;
      };

      if (!projectId || !inboundMessage?.trim()) {
        return NextResponse.json(
          { error: "Project ID and message are required" },
          { status: 400 },
        );
      }

      const cleanInstructions = typeof instructions === "string"
        ? instructions.trim().slice(0, MAX_INSTRUCTIONS_LENGTH)
        : "";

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

      const existing = typeof messageId === "string"
        ? await repositories.messages.getById(messageId)
        : null;
      const message = existing && existing.projectId === projectId
        ? existing
        : await repositories.messages.create({
            orgId,
            projectId,
            clientId: project.clientId,
            direction: "inbound",
            channel: "email",
            text: inboundMessage.trim(),
            sentBy: null,
            occurredAt: new Date(),
          });

      // Step 1: classify + analyse coverage
      const classification = classifyMessageLocal(inboundMessage);
      const analysis = analyzeClientMessage(inboundMessage, classification.messageType);

      // Step 2: structured, isolated context (client profile, facts, tasks,
      // commitments, evidence, knowledge, conversation).
      const context = await buildClientReplyContext(
        repositories,
        projectId,
        inboundMessage,
        message.id,
        new ProjectKnowledgeService(repositories, container.aiExecutor),
      );

      // Step 3: generate
      let draftResult;
      let aiServiceIssue = false;
      try {
        draftResult = await aiService.draftClientReply({
          client: context.client,
          project: context.project,
          facts: context.facts,
          tasks: context.tasks,
          commitments: context.commitments,
          evidence: context.evidence,
          knowledge: context.knowledge,
          conversation: context.conversation,
          instructions: cleanInstructions || undefined,
          messageType: classification.messageType,
          coverageItems: analysis.items.map((item) => ({
            id: item.id,
            text: item.text,
            type: item.type,
          })),
        });
        if (!draftResult.draftText?.trim()) {
          throw new Error("Empty draft");
        }
      } catch (primaryError) {
        const errorMsg = primaryError instanceof Error ? primaryError.message : String(primaryError);
        // Server-side diagnostics only; never returned to the client.
        console.warn(
          `[draft-reply] AI generation failed: ${errorMsg.replace(/sk-[A-Za-z0-9_\-]+/g, "sk-***")}`,
        );

        // A failed generation must surface as an error, never as a successful
        // mock reply or a silent fallback to another provider configuration.
        return NextResponse.json(
          { error: "AI reply generation failed. Please try again or write the reply manually." },
          { status: 502 },
        );
      }

      const coverage = validateCoverage(draftResult.draftText, analysis.items);

      // Claim safety (optional, non-blocking)
      let flags: ClaimFlagDraft[] = [];
      if (classification.requiresClaimCheck) {
        try {
          const safetyResult = await aiService.checkClaimSafety({
            draftText: draftResult.draftText,
            projectFacts: context.facts,
          });
          flags = safetyResult.flags;
        } catch {
          flags = [];
        }
      }

      // Commitment extraction (optional, non-blocking)
      let candidateCommitments: Array<{ text: string; dueAt: string | null; sourcePhrase: string }> = [];
      if (classification.requiresCommitmentCheck || classification.messageType === "GREETING") {
        try {
          const commitmentResult = await aiService.extractCommitments({
            replyText: draftResult.draftText,
            projectName: project.name,
          });
          candidateCommitments = commitmentResult.commitments
            .filter((c) => c.text.trim().length > 0)
            .map((c) => ({ text: c.text, dueAt: c.dueAt, sourcePhrase: c.text }));
        } catch {
          candidateCommitments = [];
        }
      }

      // Deterministic related-task match
      const relatedTasks = context.tasks
        .filter((task) => {
          const messageWords = inboundMessage.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
          return messageWords.some((w) => task.title.toLowerCase().includes(w));
        })
        .slice(0, 3)
        .map((task) => ({ id: task.id, title: task.title, status: task.status }));

      // Persist generation metadata + a new draft version.
      let draftId: string | null = null;
      let draftVersion: number | null = null;
      try {
        const aiRun = await repositories.events.createAiRun({
          orgId,
          projectId,
          runType: "reply-draft",
          promptVersion: CLIENT_REPLY_PROMPT_VERSION,
          model: "organisation-routing",
          contextSources: [
            `facts:${context.facts.length}`,
            `tasks:${context.tasks.length}`,
            `events:${context.evidence.length}`,
            `knowledge:${context.knowledge.length}`,
            `messages:${context.conversation.history.length}`,
          ],
          output: draftResult.draftText,
        });

        const currentDraft = await repositories.messages.getReplyDraftByMessage(message.id);
        const nextVersion = (currentDraft?.version ?? 0) + 1;
        if (currentDraft) {
          await repositories.messages.updateReplyDraft(currentDraft.id, {
            supersededAt: new Date(),
          });
        }

        const draft = await repositories.messages.createReplyDraft({
          orgId,
          projectId,
          inboundMessageId: message.id,
          developerId: authUser.person.id,
          aiRunId: aiRun.id,
          draftText: draftResult.draftText,
          instructions: cleanInstructions || null,
          version: nextVersion,
          claimFlags: flags.map((f) => ({
            claim: f.claim,
            class: f.class,
            evidenceFound: f.evidenceFound,
            evidenceRefs: f.evidenceRefs,
          })),
          status: "draft",
        });
        draftId = draft.id;
        draftVersion = draft.version;

        await repositories.events.create({
          orgId,
          projectId,
          taskId: null,
          actorId: authUser.person.id,
          eventType: "REPLY_DRAFTED",
          payload: {
            messageId: message.id,
            draftId: draft.id,
            version: draft.version,
            messageType: classification.messageType,
          },
        });
      } catch {
        // Still return the generated text if persistence fails.
      }

      return NextResponse.json({
        draftText: draftResult.draftText,
        aiServiceIssue,
        claimFlags: flags,
        messageType: classification.messageType,
        confidence: classification.confidence,
        potentialTasks: draftResult.potentialTasks ?? [],
        coverage: {
          score: coverage.score,
          isComplete: coverage.isComplete,
          totalItems: analysis.items.filter((i) => i.mustAddress).length,
          coveredItems: coverage.covered.length,
          missingItems: analysis.items.filter((i) => coverage.missing.includes(i.id)).map((i) => i.text),
        },
        draft: {
          id: draftId,
          draftText: draftResult.draftText,
          version: draftVersion,
          claimFlags: flags,
          candidateCommitments,
          aiServiceIssue,
          potentialTasks: draftResult.potentialTasks ?? [],
        },
        relatedTasks,
        messageId: message.id,
        contextUsed: {
          facts: context.facts.length,
          tasks: context.tasks.length,
          evidence: context.evidence.length,
          knowledge: context.knowledge.length,
          messages: context.conversation.history.length,
        },
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to generate draft" },
        { status: 500 },
      );
    }
  });
}

/**
 * Draft lifecycle: edit the current text/instructions, or discard the draft.
 * Discard is persistent (status stored in the database), not a visual-only action.
 */
export async function PATCH(request: Request) {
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
      const body = await request.json();
      const { draftId, action, draftText, instructions } = body as {
        draftId?: string;
        action?: "discard" | "edit";
        draftText?: string;
        instructions?: string;
      };

      if (!draftId || !action || (action !== "discard" && action !== "edit")) {
        return NextResponse.json({ error: "draftId and a valid action are required" }, { status: 400 });
      }

      const draft = await repositories.messages.getReplyDraft(draftId);
      if (!draft || draft.orgId !== orgId) {
        return NextResponse.json({ error: "Draft not found" }, { status: 404 });
      }
      if (draft.developerId !== authUser.person.id && !seesAllOrgProjects(authUser.person)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      if (action === "discard") {
        const updated = await repositories.messages.updateReplyDraft(draftId, {
          status: "discarded",
        });
        return NextResponse.json({ draft: updated });
      }

      const cleanText = typeof draftText === "string" ? draftText.trim() : draft.draftText;
      if (!cleanText) {
        return NextResponse.json({ error: "Draft text cannot be empty" }, { status: 400 });
      }
      const cleanInstructions = typeof instructions === "string"
        ? instructions.trim().slice(0, MAX_INSTRUCTIONS_LENGTH)
        : draft.instructions;

      const updated = await repositories.messages.updateReplyDraft(draftId, {
        draftText: cleanText,
        instructions: cleanInstructions || null,
      });
      return NextResponse.json({ draft: updated });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to update draft" },
        { status: 500 },
      );
    }
  });
}
