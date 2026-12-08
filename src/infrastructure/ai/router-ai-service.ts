import type {
  AiService,
  ClaimFlagDraft,
  ClaimSafetyInput,
  ClaimSafetyResult,
  CommitmentExtractInput,
  CommitmentExtractResult,
  DayCloseAssistInput,
  DayCloseAssistResult,
  DraftReplyInput,
  DraftReplyResult,
  PotentialTaskSuggestion,
  EscalationBriefInput,
  EscalationBriefResult,
  EscalationReminderInput,
  EscalationReminderResult,
  ProjectBriefInput,
  ProjectBriefResult,
  QaChecklistInput,
  QaChecklistResult,
  SuggestTasksInput,
  SuggestTasksResult,
  TaskRescueInput,
  TaskRescueResult,
  WeeklyPlanInput,
  WeeklyPlanResult,
} from "./contracts/ai";
import type { AiExecutor } from "./router";
import { CLIENT_REPLY_PROMPT_V7 } from "@/ai/prompts/client-reply-v7";
import { CLAIM_SAFETY_PROMPT_V2 } from "@/ai/prompts/claim-safety-v2";
import { COMMITMENT_EXTRACT_STRICT } from "@/ai/prompts/commitment-extract-strict-v1";

/**
 * Validate and sanitize AI task suggestions. Invalid items are dropped rather
 * than silently entering the UI; the reply itself is never discarded because of
 * a bad suggestion list.
 */
export function sanitizePotentialTasks(raw: unknown): PotentialTaskSuggestion[] {
  if (!Array.isArray(raw)) return [];
  const out: PotentialTaskSuggestion[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const title = typeof (item as Record<string, unknown>).title === "string"
      ? ((item as Record<string, unknown>).title as string).trim()
      : "";
    const description = typeof (item as Record<string, unknown>).description === "string"
      ? ((item as Record<string, unknown>).description as string).trim()
      : "";
    if (!title || !description) continue;
    out.push({ title: title.slice(0, 200), description: description.slice(0, 2000) });
    if (out.length >= 5) break;
  }
  return out;
}

export class RouterAiService implements AiService {
  constructor(private executor: AiExecutor) {}

  async draftClientReply(input: DraftReplyInput): Promise<DraftReplyResult> {
    const prompt = CLIENT_REPLY_PROMPT_V7.build({
      client: input.client,
      project: input.project,
      facts: input.facts,
      tasks: input.tasks,
      commitments: input.commitments,
      evidence: input.evidence,
      knowledge: input.knowledge,
      conversation: input.conversation,
      instructions: input.instructions,
    });

    const result = await this.executor.generateStructured<{
      reply: string;
      messageType: string;
      confidence: string;
      potentialTasks?: unknown;
    }>("CLIENT_REPLY", prompt);

    const reply = typeof result.data.reply === "string" ? result.data.reply.trim() : "";
    if (!reply) {
      throw new Error("AI returned an empty client reply");
    }
    // Guard against the model leaking internal guidance into the reply.
    if (/<\/?message>|SYSTEM RULES|ABSOLUTE RULES|RETURN JSON ONLY/i.test(reply)) {
      throw new Error("AI reply contained internal instructions");
    }

    const messageType = typeof result.data.messageType === "string" ? result.data.messageType.trim() : "";
    if (!messageType) {
      throw new Error("AI response missing messageType");
    }
    const confidence = typeof result.data.confidence === "string" ? result.data.confidence.trim() : "";
    if (!["high", "medium", "low"].includes(confidence)) {
      throw new Error("AI response missing or invalid confidence");
    }

    const claimFlags = [] as ClaimFlagDraft[];
    const commitments: Array<{ text: string; dueAt: string | null; sourcePhrase: string }> = [];

    return {
      draftText: reply,
      claimFlags,
      messageType,
      confidence,
      commitments,
      relatedTaskIds: [],
      suggestedTasks: [],
      potentialTasks: sanitizePotentialTasks(result.data.potentialTasks),
    };
  }

  async checkClaimSafety(input: ClaimSafetyInput): Promise<ClaimSafetyResult> {
    const prompt = CLAIM_SAFETY_PROMPT_V2.build({
      projectFacts: input.projectFacts,
      recentActivity: [],
      openCommitments: [],
      draft: input.draftText,
    });

    const result = await this.executor.generateStructured<{
      claims: Array<{ text: string; type: string; supported: boolean; reason: string }>;
    }>("CLAIM_SAFETY", prompt);

    const rawClaims = Array.isArray(result.data.claims) ? result.data.claims : [];

    const flags = rawClaims.map((c) => ({
      claim: typeof c.text === "string" ? c.text.trim() : "",
      class: this.mapClaimType(c.type),
      evidenceFound: c.supported,
      evidenceRefs: [],
    }));

    return { flags };
  }

  async extractCommitments(input: CommitmentExtractInput): Promise<CommitmentExtractResult> {
    const prompt = COMMITMENT_EXTRACT_STRICT.build({
      replyText: input.replyText,
      projectName: input.projectName,
    });

    const result = await this.executor.generateStructured<{
      commitments: Array<{ text: string; dueAt: string | null; confidence: string }>;
    }>("COMMITMENT_EXTRACT", prompt);

    return {
      commitments: result.data.commitments
        .filter((c) => c.confidence === "high")
        .map((c) => ({
          text: c.text,
          dueAt: c.dueAt,
          sourcePhrase: c.text,
        })),
    };
  }

  async suggestDayCloseUpdate(input: DayCloseAssistInput): Promise<DayCloseAssistResult> {
    const prompt = `Suggest a brief day-close update for task "${input.taskTitle}".
Last update: ${input.recentUpdates[0]?.note ?? "None"}.
Return 1-2 sentences maximum.`;

    const result = await this.executor.generateText("DAY_CLOSE_ASSIST", prompt);
    return { suggestion: result.text, aiSuggested: true };
  }

  async suggestTasks(input: SuggestTasksInput): Promise<SuggestTasksResult> {
    const prompt = `Project: ${input.projectName}
Source: ${input.source}
${input.clientMessage ? `Client message: ${input.clientMessage}` : ""}
Active tasks: ${input.activeTasks.map((t) => `- ${t.title} (${t.status})`).join("\n")}
Knowledge: ${input.knowledge.map((k) => `- ${k.topic}: ${k.content}`).join("\n")}

Return JSON: { "suggestions": [{ "title": "", "reason": "", "relatedTaskId": null|"" }] }`;

    const result = await this.executor.generateStructured<{
      suggestions: Array<{ title: string; reason: string; relatedTaskId?: string | null }>;
    }>("TASK_SUGGEST", prompt);

    const validIds = new Set(input.activeTasks.map((t) => t.id));
    return {
      suggestions: result.data.suggestions
        .filter((s) => s.title.trim().length > 4)
        .map((s) => {
          const relatedId = s.relatedTaskId && validIds.has(s.relatedTaskId) ? s.relatedTaskId : null;
          const related = relatedId ? input.activeTasks.find((t) => t.id === relatedId) : null;
          return {
            title: s.title.trim().slice(0, 160),
            reason: s.reason.trim(),
            relatedTaskId: relatedId,
            relatedTaskTitle: related?.title ?? null,
          };
        }),
    };
  }

  async generateProjectBrief(input: ProjectBriefInput): Promise<ProjectBriefResult> {
    const prompt = `Generate a concise project brief for: ${input.projectName}

Facts:
${input.projectFacts.slice(0, 10).map((f) => `- ${f}`).join("\n")}

Active work:
${input.activeTasks.slice(0, 5).map((t) => `- ${t}`).join("\n")}

Commitments:
${input.openCommitments.slice(0, 5).map((c) => `- ${c}`).join("\n")}

Blockers:
${input.blockers.slice(0, 3).map((b) => `- ${b}`).join("\n")}

Team:
${input.team.map((t) => `- ${t.name} (${t.role})`).join("\n")}

Answer: What is this? Who is the client? What are we building? Current focus? Blocked? Promised?
Keep it under 200 words.`;

    const result = await this.executor.generateText("PROJECT_BRIEF", prompt);
    return { brief: result.text, generatedAt: new Date().toISOString() };
  }

  async generateWeeklyPlan(input: WeeklyPlanInput): Promise<WeeklyPlanResult> {
    const prompt = `Suggest this week's work for ${input.activeProjects.length} projects.

${input.activeProjects.map((p) => `
Project: ${p.name}
Active: ${p.activeTasks.slice(0, 5).join(", ")}
Commitments: ${p.openCommitments.slice(0, 3).join(", ")}
Blockers: ${p.blockers.slice(0, 3).join(", ")}
Knowledge: ${p.knowledge.slice(0, 3).join(", ")}
`).join("\n")}

People: ${input.people.map((p) => `${p.name} (${p.role})`).join(", ")}

Last week unfinished: ${input.lastWeekUnfinished.slice(0, 10).join(", ")}

Return JSON: { "suggestions": [{ "title": "", "reason": "", "suggestedAssignee": "", "priority": "high|medium|low" }] }
Group into meaningful outcomes. Max 10.`;

    const result = await this.executor.generateStructured<{
      suggestions: Array<{ title: string; reason: string; suggestedAssignee?: string; priority?: string }>;
    }>("WEEKLY_PLAN_ASSIST", prompt);

    return {
      suggestions: result.data.suggestions
        .filter((s) => s.title.trim().length > 4)
        .slice(0, 10)
        .map((s) => ({
          title: s.title.trim().slice(0, 160),
          reason: s.reason.trim(),
          suggestedAssignee: s.suggestedAssignee || undefined,
          priority: (["high", "medium", "low"].includes(s.priority ?? "") ? s.priority : "medium") as "high" | "medium" | "low",
        })),
    };
  }

  async generateQaChecklist(input: QaChecklistInput): Promise<QaChecklistResult> {
    const prompt = `Generate a QA test checklist for: "${input.taskTitle}"
Project: ${input.projectName}

Context:
${input.projectFacts.slice(0, 5).map((f) => `- ${f}`).join("\n")}

Knowledge:
${input.knowledge.slice(0, 5).map((k) => `- ${k}`).join("\n")}

Recent changes:
${input.recentChanges.slice(0, 5).map((c) => `- ${c}`).join("\n")}

Return JSON: { "items": ["test 1", "test 2", ...] }
Focus on real validation steps. Max 10 items.`;

    const result = await this.executor.generateStructured<{ items: string[] }>("QA_CHECKLIST", prompt);
    return { items: result.data.items.filter((i) => i.trim().length > 2).slice(0, 10) };
  }

  async generateEscalationReminder(input: EscalationReminderInput): Promise<EscalationReminderResult> {
    const prompt = `Write a brief, human reminder for a developer about their task.

Task: ${input.taskTitle}
Project: ${input.projectName}
Escalation: ${input.escalationLevel}
Reason: ${input.reason}
Detail: ${input.detail}
${input.dueAt ? `Due: ${input.dueAt}` : ""}
${input.blockerDescription ? `Blocker: ${input.blockerDescription}` : ""}
${input.commitmentText ? `Commitment: ${input.commitmentText}` : ""}

Rules:
- Be direct and helpful, never shaming
- Max 2 sentences
- Focus on what to do next
- Reference specific context (deadline, blocker, QA feedback)

Return JSON: { "message": "..." }`;

    const result = await this.executor.generateStructured<{ message: string }>("ESCALATION_REMINDER", prompt);
    return { message: result.data.message };
  }

  async generateEscalationBrief(input: EscalationBriefInput): Promise<EscalationBriefResult> {
    if (input.items.length === 0) {
      return { brief: "Everything is on track. No escalations." };
    }
    const itemsText = input.items.map((i) =>
      `- ${i.escalationLevel}: ${i.taskTitle} (${i.assigneeName}, ${i.projectName}) — ${i.detail}`,
    ).join("\n");

    const prompt = `Summarize these escalations for a ${input.scope}:

${itemsText}

Rules:
- Max 3 bullet points
- Group by severity (Critical, Urgent, Attention)
- Use names
- Be concise

Return JSON: { "brief": "..." }`;

    const result = await this.executor.generateStructured<{ brief: string }>("ESCALATION_BRIEF", prompt);
    return { brief: result.data.brief };
  }

  async generateTaskRescue(input: TaskRescueInput): Promise<TaskRescueResult> {
    const prompt = `Suggest next steps to help a developer move forward on a stalled task.

Task: ${input.taskTitle}
Latest update: ${input.latestUpdate ?? "None"}
Blocker: ${input.blocker ?? "None"}
QA feedback: ${input.qaFeedback ?? "None"}

Project context:
${input.projectFacts.slice(0, 5).map((f) => `- ${f}`).join("\n")}

Recent client messages:
${input.recentClientMessages.slice(0, 3).map((m) => `- ${m}`).join("\n")}

Rules:
- Max 4 actionable suggestions
- Be specific to this task
- Do not suggest things already done

Return JSON: { "suggestions": ["...", "..."] }`;

    const result = await this.executor.generateStructured<{ suggestions: string[] }>("TASK_RESCUE", prompt);
    return { suggestions: result.data.suggestions.filter((s: string) => s.trim().length > 5).slice(0, 4) };
  }

  private mapClaimType(type: string): "informational" | "verifiable" | "commitment" {
    const upper = type.toUpperCase();
    if (upper === "FACT" || upper === "VERIFIABLE") return "verifiable";
    if (upper === "COMMITMENT") return "commitment";
    return "informational";
  }
}
