import type {
  AiService,
  DraftReplyInput,
  DraftReplyResult,
  ClaimSafetyInput,
  ClaimSafetyResult,
  CommitmentExtractInput,
  CommitmentExtractResult,
  DayCloseAssistInput,
  DayCloseAssistResult,
  ProjectBriefInput,
  ProjectBriefResult,
  QaChecklistInput,
  QaChecklistResult,
  SuggestTasksInput,
  SuggestTasksResult,
  TaskSuggestion,
  ClaimFlagDraft,
  WeeklyPlanInput,
  WeeklyPlanResult,
  EscalationReminderInput,
  EscalationReminderResult,
  EscalationBriefInput,
  EscalationBriefResult,
  TaskRescueInput,
  TaskRescueResult,
} from "@/infrastructure/ai/contracts/ai";

/** Topic clusters used to relate client messages to existing work. */
const TOPIC_CLUSTERS: Array<{ name: string; keywords: string[] }> = [
  { name: "auth", keywords: ["auth", "login", "log in", "signin", "sign in", "sso", "otp", "session", "password", "token"] },
  { name: "form", keywords: ["form", "questionnaire", "survey", "question", "field", "input", "progress"] },
  { name: "payment", keywords: ["payment", "checkout", "invoice", "billing", "charge", "card", "subscription"] },
  { name: "deploy", keywords: ["deploy", "staging", "production", "release", "environment"] },
  { name: "api", keywords: ["api", "endpoint", "integration", "webhook", "sync"] },
  { name: "ui", keywords: ["ui", "button", "css", "layout", "design", "page", "screen"] },
  { name: "data", keywords: ["data", "database", "migration", "import", "export", "report"] },
  { name: "perf", keywords: ["slow", "performance", "speed", "timeout", "latency"] },
];

function clustersFor(text: string): Set<string> {
  const lower = text.toLowerCase();
  const found = new Set<string>();
  for (const cluster of TOPIC_CLUSTERS) {
    if (cluster.keywords.some((kw) => lower.includes(kw))) {
      found.add(cluster.name);
    }
  }
  return found;
}

function buildMultiItemReply(
  coverageItems: Array<{ id: string; text: string; type: string }>,
  _projectName: string,
  _activeTasks?: string[],
): string {
  const grouped = groupItemsByType(coverageItems);
  const parts: string[] = [];

  if (grouped.access_update) {
    parts.push(` I'll take care of the access changes`);
  }
  if (grouped.page_change) {
    parts.push(` update the relevant page/section`);
  }
  if (grouped.form_field || grouped.data_mapping) {
    const fieldMentions = [...(grouped.form_field || []), ...(grouped.data_mapping || [])]
      .map((i) => i.text.slice(0, 50)).join(" and ");
    parts.push(` add the required field and handle the mapping (${fieldMentions})`);
  }
  if (grouped.validation_change) {
    parts.push(` update the validation as requested`);
  }
  if (grouped.pr_update) {
    parts.push(` update the PR with those changes`);
  }
  if (grouped.reminder_logic) {
    parts.push(` wire it into the existing reminder flow with the 7-day warning and same-day handling`);
  }
  if (grouped.deployment || grouped.qa_requirement) {
    parts.push(` verify everything once the changes are live`);
  }

  if (parts.length === 0) {
    return ` I'll take care of all of that. I'll verify the changes once they're in.`;
  }

  return ` Got it.${parts.join(",")}. I'll verify everything once the changes are in.`;
}

function groupItemsByType(items: Array<{ id: string; text: string; type: string }>): Record<string, Array<{ id: string; text: string; type: string }>> {
  const grouped: Record<string, Array<{ id: string; text: string; type: string }>> = {};
  for (const item of items) {
    if (!grouped[item.type]) grouped[item.type] = [];
    grouped[item.type].push(item);
  }
  return grouped;
}

export class MockAiService implements AiService {
  async draftClientReply(input: DraftReplyInput): Promise<DraftReplyResult> {
    const clientName = input.client.name;
    const projectName = input.project.name;
    const inboundMessage = input.conversation.latestInboundMessage;
    const coverageItems = input.coverageItems ?? [];
    const activeTasks = input.tasks.map((task) => task.title);
    const isUrgent = inboundMessage.toLowerCase().includes("urgent") ||
      inboundMessage.toLowerCase().includes("blocking") ||
      inboundMessage.toLowerCase().includes("can't log in");

    const firstName = clientName.split(" ")[0];
    let body: string;
    let commitmentClaim = "";

    const hasCoverageItems = coverageItems.length > 0;

    const activeTaskLine = activeTasks.length > 0 && !hasCoverageItems
      ? ` This is actively being worked on right now — ${activeTasks[0]} is in progress, and I'll share concrete results as soon as it's verified.`
      : "";

    if (isUrgent) {
      body = ` We've identified the issue and we're working on a fix now. I'll update you as soon as it's resolved.`;
      commitmentClaim = "update once resolved";
    } else if (hasCoverageItems && coverageItems.length >= 4) {
      body = buildMultiItemReply(coverageItems, projectName, activeTasks);
    } else if (hasCoverageItems && coverageItems.length >= 2) {
      body = ` I've received your message and I'm reviewing the requests now. I'll address each point and follow up shortly.`;
      commitmentClaim = "review and follow up";
    } else if (inboundMessage.toLowerCase().includes("status") || inboundMessage.toLowerCase().includes("update")) {
      body = ` We're making good progress on ${projectName}. The current phase is on track and we'll have a more detailed update for you soon.`;
      commitmentClaim = "detailed update soon";
    } else if (inboundMessage.toLowerCase().includes("when") || inboundMessage.toLowerCase().includes("expect")) {
      body = ` We're actively working on this. I'll have it completed and ready for testing soon.`;
      commitmentClaim = "completed soon";
    } else if (inboundMessage.toLowerCase().includes("thanks") || inboundMessage.toLowerCase().includes("thank you")) {
      body = ` You're welcome.`;
    } else if (inboundMessage.toLowerCase().includes("hi") || inboundMessage.toLowerCase().includes("hello") || inboundMessage.toLowerCase().includes("hey")) {
      body = ` Good to hear from you. How can I help?`;
    } else if (activeTaskLine) {
      body = activeTaskLine;
    } else {
      body = ` Got it. I'll look into this and get back to you.`;
      commitmentClaim = "follow-up";
    }

    const draftText = `Hi ${firstName},${body}`;

    const flags: ClaimFlagDraft[] = [];
    if (commitmentClaim) {
      flags.push({ claim: commitmentClaim, class: "commitment", evidenceFound: false, evidenceRefs: [] });
    }

    // Deterministic demo suggestion so the Potential tasks UI is exercisable
    // in mock mode (the QA/E2E provider).
    const potentialTasks = /login|otp/i.test(inboundMessage)
      ? [{
          title: "Fix OTP login loop",
          description: "Investigate and resolve the login loop reported by the client.",
        }]
      : [];

    return { draftText, claimFlags: flags, potentialTasks };
  }

  async checkClaimSafety(input: ClaimSafetyInput): Promise<ClaimSafetyResult> {
    const flags: ClaimSafetyResult["flags"] = [];
    const text = input.draftText.toLowerCase();

    const commitmentPatterns = [
      /by (tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)/,
      /within the next (\d+ )?(hours|days)/,
      /will have .+ (completed|ready|done|deployed|fixed)/,
      /I can confirm/,
    ];

    const verifiablePatterns = [
      /reproduced the (issue|problem|bug)/,
      /identified the (issue|problem|cause|root cause)/,
      /(fixed|resolved|deployed|patched)/,
    ];

    for (const pattern of commitmentPatterns) {
      const match = text.match(pattern);
      if (match) {
        flags.push({
          claim: match[0],
          class: "commitment",
          evidenceFound: false,
          evidenceRefs: [],
        });
      }
    }

    for (const pattern of verifiablePatterns) {
      const match = text.match(pattern);
      if (match && !flags.some((f) => f.claim === match[0])) {
        flags.push({
          claim: match[0],
          class: "verifiable",
          evidenceFound: false,
          evidenceRefs: [],
        });
      }
    }

    return { flags };
  }

  async suggestDayCloseUpdate(input: DayCloseAssistInput): Promise<DayCloseAssistResult> {
    const lastUpdate = input.recentUpdates[0];
    if (lastUpdate?.choice === "progress" && lastUpdate.note) {
      return {
        suggestion: `Continued work: ${lastUpdate.note}`,
        aiSuggested: true,
      };
    }
    return {
      suggestion: `Worked on ${input.taskTitle}`,
      aiSuggested: true,
    };
  }

  async suggestTasks(input: SuggestTasksInput): Promise<SuggestTasksResult> {
    const suggestions: TaskSuggestion[] = [];

    if (input.source === "client_message" && input.clientMessage) {
      const message = input.clientMessage;
      const messageClusters = clustersFor(message);
      const actionWords = /(fix|complete|finish|add|build|implement|deploy|make sure|ensure|resolve|still|again|not working|doesn'?t|broken|fails?|loops?)/i;

      // Detect requests that map to existing tasks (avoid duplicate work)
      const relatedTask = input.activeTasks.find((task) => {
        const taskClusters = clustersFor(task.title);
        const overlap = [...taskClusters].some((c) => messageClusters.has(c));
        return overlap;
      });

      const sentences = message
        .split(/[.!?\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 8);

      const actionable = sentences.filter((s) => actionWords.test(s));

      if (relatedTask) {
        // The message relates to existing work — surface it, don't duplicate
        suggestions.push({
          title: relatedTask.title,
          reason: `Related to an existing task. Attaching the client message keeps context in one place.`,
          relatedTaskId: relatedTask.id,
          relatedTaskTitle: relatedTask.title,
        });
      }

      for (const sentence of actionable.slice(0, 3)) {
        if (relatedTask && clustersFor(sentence).size > 0) {
          const sentenceClusters = clustersFor(sentence);
          const taskClusters = clustersFor(relatedTask.title);
          if ([...sentenceClusters].some((c) => taskClusters.has(c))) continue;
        }
        const cleaned = sentence.replace(/^(can you|could you|please|we need|we want|i need)\s+/i, "").trim();
        const title = this.toDeliverableTitle(cleaned);
        if (title.length > 8) {
          suggestions.push({
            title,
            reason: `Client explicitly requested this in their message.`,
            relatedTaskId: null,
            relatedTaskTitle: null,
          });
        }
      }
    }

    if (input.source === "weekly_plan") {
      // Suggest from pending work knowledge and unfinished tasks
      const pendingKnowledge = input.knowledge.filter((k) => k.topic === "pending_work" || k.topic === "next_steps");
      for (const entry of pendingKnowledge.slice(0, 2)) {
        const lines = entry.content
          .split("\n")
          .map((l) => l.replace(/^[-*•]\s*/, "").trim())
          .filter((l) => l.length > 10 && !/^pending work mentioned/i.test(l));
        for (const line of lines.slice(0, 3)) {
          suggestions.push({
            title: this.toDeliverableTitle(line),
            reason: "Pending work mentioned in project knowledge",
            relatedTaskId: null,
            relatedTaskTitle: null,
          });
        }
      }

      const unfinished = input.activeTasks.filter((t) => t.status !== "completed" && t.status !== "cancelled");
      for (const task of unfinished.slice(0, 3)) {
        suggestions.push({
          title: task.title,
          reason: "Unfinished task from last week",
          relatedTaskId: task.id,
          relatedTaskTitle: task.title,
        });
      }
    }

    // Deduplicate by title
    const seen = new Set<string>();
    const unique = suggestions.filter((s) => {
      const key = s.title.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    return { suggestions: unique.slice(0, 5) };
  }

  /** Phrase a raw request as a meaningful deliverable, not a micro-task. */
  private toDeliverableTitle(raw: string): string {
    let text = raw.replace(/\s+/g, " ").trim();
    text = text.replace(/^(fix|repair)\s+/i, "Fix and verify ");
    text = text.replace(/^(complete|finish|build|implement|add)\s+/i, "Complete and verify ");
    text = text.replace(/^(make sure|ensure)\s+that\s+/i, "Verify ");
    text = text.replace(/^(make sure|ensure)\s+/i, "Verify ");
    text = text.replace(/^(resolve)\s+/i, "Resolve and verify ");
    // Capitalize
    text = text.charAt(0).toUpperCase() + text.slice(1);
    return text.slice(0, 160);
  }

  async extractCommitments(_input: CommitmentExtractInput): Promise<CommitmentExtractResult> {
    return { commitments: [] };
  }

  async generateProjectBrief(input: ProjectBriefInput): Promise<ProjectBriefResult> {
    return {
      brief: `${input.projectName}: ${input.activeTasks.length} active tasks, ${input.openCommitments.length} commitments. ${input.blockers.length > 0 ? "Has blockers." : "No blockers."}`,
      generatedAt: new Date().toISOString(),
    };
  }

  async generateWeeklyPlan(input: WeeklyPlanInput): Promise<WeeklyPlanResult> {
    return {
      suggestions: input.lastWeekUnfinished.slice(0, 5).map((t) => ({
        title: t,
        reason: "Unfinished from last week",
        priority: "medium" as const,
      })),
    };
  }

  async generateQaChecklist(input: QaChecklistInput): Promise<QaChecklistResult> {
    return {
      items: [
        `Verify ${input.taskTitle} works correctly`,
        `Test edge cases for ${input.taskTitle}`,
        `Check related functionality is not broken`,
      ],
    };
  }

  async generateEscalationReminder(input: EscalationReminderInput): Promise<EscalationReminderResult> {
    const parts: string[] = [];
    if (input.blockerDescription) {
      parts.push(`${input.taskTitle} is blocked: ${input.blockerDescription}. Update the blocker or ask for help.`);
    } else if (input.dueAt) {
      parts.push(`${input.taskTitle} is due ${input.dueAt} and ${input.detail.toLowerCase()}. Add a quick progress update, or mark it blocked if you're waiting on something.`);
    } else {
      parts.push(`${input.taskTitle} ${input.detail.toLowerCase()}. Please add an update.`);
    }
    return { message: parts.join(" ") };
  }

  async generateEscalationBrief(input: EscalationBriefInput): Promise<EscalationBriefResult> {
    if (input.items.length === 0) {
      return { brief: "Everything is on track. No escalations." };
    }
    const critical = input.items.filter((i) => i.escalationLevel === "CRITICAL");
    const urgent = input.items.filter((i) => i.escalationLevel === "URGENT");
    const attention = input.items.filter((i) => i.escalationLevel === "ATTENTION");
    const parts: string[] = [];
    if (critical.length > 0) {
      parts.push(`${critical.length} critical: ${critical.map((i) => `${i.taskTitle} (${i.assigneeName})`).join(", ")}.`);
    }
    if (urgent.length > 0) {
      parts.push(`${urgent.length} urgent: ${urgent.map((i) => `${i.taskTitle} (${i.assigneeName})`).join(", ")}.`);
    }
    if (attention.length > 0) {
      parts.push(`${attention.length} need attention.`);
    }
    return { brief: `Today needs attention: ${parts.join(" ")}` };
  }

  async generateTaskRescue(input: TaskRescueInput): Promise<TaskRescueResult> {
    const suggestions: string[] = [];
    if (input.blocker) {
      suggestions.push(`Resolve the blocker: ${input.blocker}. If it's external, update the blocker description and notify your lead.`);
    }
    if (input.qaFeedback) {
      suggestions.push(`Address QA feedback: ${input.qaFeedback}`);
    }
    suggestions.push(`Add a brief progress update describing the next concrete step.`);
    suggestions.push(`If the scope has changed, update the task description or split it into smaller tasks.`);
    return { suggestions: suggestions.slice(0, 4) };
  }
}
