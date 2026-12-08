import type { Repositories } from "@/application/services";
import type { Client } from "@/domain/clients/client";
import type { ProjectKnowledgeService } from "@/application/knowledge/project-knowledge-service";

/**
 * Structured context for client reply generation.
 *
 * This layer is deliberately independent of the writing prompt: it retrieves
 * and shapes data, and the prompt renders it. Changing the prompt must not
 * require changing this file, and vice versa.
 */

export interface ClientReplyConversationEntry {
  direction: "inbound" | "outbound";
  text: string;
  occurredAt: string; // ISO timestamp
  sentBy: string | null;
}

export interface ClientReplyTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  assigneeName: string | null;
}

export interface ClientReplyCommitment {
  id: string;
  text: string;
  dueAt: string | null;
  status: string;
}

export interface ClientReplyContext {
  client: {
    name: string;
    technicalLevel: string;
    communicationTone: string;
    preferredDetail: string;
    preferredLanguage: string;
    terminologyNotes: string | null;
    communicationNotes: string | null;
  };
  project: { id: string; name: string; description: string | null };
  overview: string | null;
  facts: string[];
  tasks: ClientReplyTask[];
  commitments: ClientReplyCommitment[];
  evidence: string[];
  knowledge: string[];
  conversation: {
    /** The exact inbound message being replied to. Never derived from history. */
    latestInboundMessage: string;
    history: ClientReplyConversationEntry[];
  };
}

const HISTORY_LIMIT = 12;
const FACT_LIMIT = 12;
const TASK_LIMIT = 5;
const COMMITMENT_LIMIT = 5;
const KNOWLEDGE_LIMIT = 6;
const EVIDENCE_LIMIT = 8;

/** Keyword-overlap relevance so unrelated records do not flood the prompt. */
function relevanceScore(text: string, messageWords: string[]): number {
  const lower = text.toLowerCase();
  let score = 0;
  for (const word of messageWords) {
    if (lower.includes(word)) score += 2;
    if (word.length >= 4 && lower.includes(word.slice(0, 4))) score += 1;
  }
  return score;
}

function messageWords(message: string): string[] {
  return message.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
}

function ranked<T>(items: T[], text: (item: T) => string, limit: number, words: string[]): T[] {
  return items
    .map((item) => ({ item, score: relevanceScore(text(item), words) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ item }) => item);
}

/** Activity events that constitute delivery evidence, formatted for the prompt. */
function formatEvidence(eventType: string, payload: Record<string, unknown>): string | null {
  switch (eventType) {
    case "GITHUB_PR_OPENED":
      return `Pull request #${payload.pr_number ?? "?"} opened: ${payload.pr_title ?? ""}`.trim();
    case "GITHUB_PR_MERGED":
      return `Pull request #${payload.pr_number ?? "?"} merged: ${payload.pr_title ?? ""}`.trim();
    case "GITHUB_COMMITS_PUSHED":
      return `${payload.commit_count ?? "?"} commits pushed to ${payload.branch ?? "unknown branch"}`;
    case "TASK_COMPLETED":
      return `Task completed: ${payload.title ?? "completion recorded"}`;
    case "BLOCKER_REPORTED":
      return `Blocker reported: ${payload.description ?? ""}`.trim();
    case "BLOCKER_RESOLVED":
      return `Blocker resolved: ${payload.description ?? ""}`.trim();
    case "COMMITMENT_CREATED":
      return `Commitment recorded: ${payload.text ?? ""}`.trim();
    case "CHECKPOINT_CREATED":
      return `Update recorded: ${payload.choice ?? ""}`.trim();
    default:
      return null;
  }
}

/**
 * Build the full, isolated context for one client reply.
 *
 * `latestInboundMessage` is always supplied explicitly by the caller and is
 * never inferred from the history array.
 */
export async function buildClientReplyContext(
  repositories: Repositories,
  projectId: string,
  latestInboundMessage: string,
  excludeMessageId?: string,
  knowledgeService?: ProjectKnowledgeService,
): Promise<ClientReplyContext> {
  const words = messageWords(latestInboundMessage);

  const project = await repositories.projects.getById(projectId);
  if (!project) throw new Error(`Project ${projectId} not found`);
  const client: Client | null = project.clientId
    ? await repositories.clients.getById(project.clientId)
    : null;

  const [allFacts, allTasks, allCommitments, allEvents, allKnowledge, allMessages] =
    await Promise.all([
      repositories.projects.getFacts(projectId),
      repositories.tasks.getByProjectId(projectId),
      repositories.commitments.getOpenByProject(projectId),
      repositories.events.getByProject(projectId, EVIDENCE_LIMIT + 8),
      repositories.knowledge.getByProject(projectId),
      repositories.messages.getByProjectId(projectId),
    ]);

  const overview = knowledgeService
    ? await knowledgeService.getProjectOverview(projectId)
    : null;
  const facts = knowledgeService
    ? (await knowledgeService.getProjectFacts(projectId)).map((fact) => fact.fact)
    : ranked(allFacts.map((f) => f.fact), (f) => f, FACT_LIMIT, words);

  const states = await repositories.tasks.getStatesByTaskIds(allTasks.map((t) => t.id));
  const assigneeIds = [...new Set(allTasks.map((t) => t.assignedTo))];
  const assignees = await repositories.people.getByIds(assigneeIds);
  const tasks: ClientReplyTask[] = ranked(
    allTasks
      .map((task) => {
        const state = states.get(task.id);
        const status = state?.status ?? "active";
        return {
          id: task.id,
          title: task.title,
          status,
          priority: task.priority,
          dueDate: task.dueDate,
          assigneeName: assignees.get(task.assignedTo)?.name ?? null,
        };
      })
      .filter((task) => task.status === "active" || task.status === "blocked"),
    (task) => `${task.title} ${task.assigneeName ?? ""}`,
    TASK_LIMIT,
    words,
  );

  const commitments: ClientReplyCommitment[] = ranked(
    allCommitments.map((c) => ({
      id: c.id,
      text: c.text,
      dueAt: c.dueAt ? c.dueAt.toISOString() : null,
      status: c.status,
    })),
    (c) => c.text,
    COMMITMENT_LIMIT,
    words,
  );

  const evidence = allEvents
    .map((event) => formatEvidence(event.eventType, event.payload))
    .filter((line): line is string => Boolean(line))
    .slice(0, EVIDENCE_LIMIT);

  const knowledge = knowledgeService
    ? (await knowledgeService.searchProjectKnowledge(projectId, latestInboundMessage, KNOWLEDGE_LIMIT))
        .map((row) => `${row.topic}: ${row.content}`)
    : ranked(
        allKnowledge.map((k) => `${k.topic}: ${k.content}`),
        (k) => k,
        KNOWLEDGE_LIMIT,
        words,
      );

  // Only messages belonging to the project's CURRENT client are part of this
  // conversation. If the client on a project changes, historical messages from
  // the previous client must not leak into the new conversation.
  const conversationMessages = allMessages
    .filter((m) => m.id !== excludeMessageId)
    .filter((m) => !project.clientId || !m.clientId || m.clientId === project.clientId)
    .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());

  const history: ClientReplyConversationEntry[] = conversationMessages
    .slice(-HISTORY_LIMIT)
    .map((m) => ({
      direction: m.direction,
      text: m.text,
      occurredAt: m.occurredAt.toISOString(),
      sentBy: m.sentBy,
    }));

  return {
    client: {
      name: client?.name ?? "Client",
      technicalLevel: client?.technicalLevel ?? "moderate",
      communicationTone: client?.communicationTone ?? "professional",
      preferredDetail: client?.preferredDetail ?? "balanced",
      preferredLanguage: client?.preferredLanguage ?? "en",
      terminologyNotes: client?.terminologyNotes ?? null,
      communicationNotes: client?.communicationNotes ?? null,
    },
    project: {
      id: project.id,
      name: project.name,
      description: project.description,
    },
    overview,
    facts,
    tasks,
    commitments,
    evidence,
    knowledge,
    conversation: {
      latestInboundMessage,
      history,
    },
  };
}
