export const TASK_SUGGESTION_PROMPT = {
  version: "task-suggestion-v1",
  build: (input: {
    projectName: string;
    source: "client_message" | "weekly_plan";
    clientMessage?: string;
    activeTasks: Array<{ id: string; title: string; status: string; assigneeName?: string }>;
    knowledge: Array<{ topic: string; content: string }>;
    recentClientMessages?: string[];
  }) => {
    const tasks = input.activeTasks.length > 0
      ? input.activeTasks.map((t) => `- [${t.id}] ${t.title} (${t.status}${t.assigneeName ? `, ${t.assigneeName}` : ""})`).join("\n")
      : "- No existing tasks.";

    const knowledge = input.knowledge.length > 0
      ? input.knowledge.slice(0, 20).map((k) => `- [${k.topic}] ${k.content.slice(0, 400)}`).join("\n")
      : "- No project knowledge.";

    const recentMessages = (input.recentClientMessages ?? []).length > 0
      ? (input.recentClientMessages ?? []).slice(0, 5).map((m) => `- ${m.slice(0, 300)}`).join("\n")
      : "- No recent client messages.";

    const sourceContext = input.source === "client_message"
      ? `CLIENT MESSAGE:
${input.clientMessage ?? ""}`
      : `RECENT CLIENT MESSAGES:
${recentMessages}

PENDING WORK KNOWLEDGE AND UNFINISHED TASKS ARE LISTED ABOVE.`;

    return `You suggest work for a software agency team. You suggest — a human admin decides. Nothing you output is created automatically.

Rules:
- A task must be a meaningful deliverable someone can focus on for hours or days (e.g. "Complete and verify authentication flow", "Fix and verify progress persistence across the 30-question workflow").
- Never suggest micro-tasks (single button changes, one-line replies, single CSS checks).
- If the input relates to an EXISTING task, set relatedTaskId to that task's id instead of suggesting a duplicate.
- Use "Complete and verify X" / "Fix and verify X" phrasing for concrete requests.
- Base suggestions only on the provided context — never invent work.
- If nothing actionable exists, return an empty list.

PROJECT: ${input.projectName}

EXISTING TASKS:
${tasks}

PROJECT KNOWLEDGE:
${knowledge}

${sourceContext}

Return JSON only:
{"suggestions": [{"title": string, "reason": string, "relatedTaskId": string | null}]}
Max 5 suggestions.`;
  },
};
