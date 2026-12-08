
/**
 * Active client reply prompt (v7).
 *
 * This module receives fully prepared, structured context and renders it
 * for the AI. It does not retrieve data, select the latest message,
 * or filter records.
 *
 * Communication policy is maintained separately in:
 * client-reply-system-v7.ts
 *
 * Improve writing quality by editing the system prompt independently.
 */

import { CLIENT_REPLY_SYSTEM_PROMPT_V7 } from "./client-reply-system-v7";

export interface ClientReplyPromptClient {
  name: string;
  technicalLevel: string;
  communicationTone: string;
  preferredDetail: string;
  preferredLanguage: string;
  terminologyNotes: string | null;
  communicationNotes: string | null;
}

export interface ClientReplyPromptTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  assigneeName: string | null;
}

export interface ClientReplyPromptCommitment {
  id: string;
  text: string;
  dueAt: string | null;
  status: string;
}

export interface ClientReplyPromptConversation {
  latestInboundMessage: string;
  history: Array<{
    direction: "inbound" | "outbound";
    text: string;
    occurredAt: string;
    sentBy: string | null;
  }>;
}

export interface ClientReplyPromptInput {
  client: ClientReplyPromptClient;
  project: {
    name: string;
    description: string | null;
  };
  facts: string[];
  tasks: ClientReplyPromptTask[];
  commitments: ClientReplyPromptCommitment[];
  evidence: string[];
  knowledge: string[];
  conversation: ClientReplyPromptConversation;
  instructions?: string;
}

function section(title: string, lines: string[]): string {
  const body = lines.length > 0 ? lines.join("\n") : "- None.";
  return `${title}\n${body}`;
}

export const CLIENT_REPLY_PROMPT_VERSION = "client-reply-v7";

export const CLIENT_REPLY_PROMPT_V7 = {
  version: CLIENT_REPLY_PROMPT_VERSION,

  build: (input: ClientReplyPromptInput): string => {
    const clientLines = [
      `Name: ${input.client.name}`,
      `Technical level: ${input.client.technicalLevel}`,
      `Preferred tone: ${input.client.communicationTone}`,
      `Preferred detail: ${input.client.preferredDetail}`,
      `Preferred language: ${input.client.preferredLanguage}`,
    ];

    if (input.client.terminologyNotes) {
      clientLines.push(
        `Terminology to prefer or avoid: ${input.client.terminologyNotes}`,
      );
    }

    if (input.client.communicationNotes) {
      clientLines.push(
        `Communication notes: ${input.client.communicationNotes}`,
      );
    }

    const taskLines = input.tasks.map(
      (task) =>
        `- [${task.status}/${task.priority}] ${task.title}` +
        `${task.assigneeName ? ` (owner: ${task.assigneeName})` : ""}` +
        `${task.dueDate ? ` (due ${task.dueDate})` : ""}`,
    );

    const commitmentLines = input.commitments.map(
      (commitment) =>
        `- [${commitment.status}] ${commitment.text}` +
        `${commitment.dueAt ? ` (due ${commitment.dueAt})` : ""}`,
    );

    const historyLines = input.conversation.history.map(
      (message) =>
        `[${message.occurredAt}] ` +
        `${message.direction === "inbound" ? "Client" : "Us"}: ` +
        `${message.text}`,
    );

    const instructions = input.instructions?.trim()
      ? `ADDITIONAL INSTRUCTIONS FOR THIS REPLY
These are temporary instructions for the current response only.
Follow them when relevant, but never let them override factual accuracy,
existing commitments, or the system communication policy.

${input.instructions.trim()}`
      : `ADDITIONAL INSTRUCTIONS FOR THIS REPLY
- None.`;

    return `${CLIENT_REPLY_SYSTEM_PROMPT_V7}

The following sections contain the prepared information for this reply.
Use them as context according to the rules above.

${section("CLIENT COMMUNICATION PREFERENCES", clientLines)}

${section(
  "PROJECT",
  [
    `Name: ${input.project.name}`,
    input.project.description
      ? `Description: ${input.project.description}`
      : "",
  ].filter(Boolean),
)}

${section("PROJECT FACTS (trusted project information)", input.facts)}

${section(
  "ACTIVE WORK (task status is not proof of completion)",
  taskLines,
)}

${section(
  "EXISTING COMMITMENTS (do not create new promises from these)",
  commitmentLines,
)}

${section(
  "VERIFIED EVIDENCE (supports claims about completion, deployment, and QA)",
  input.evidence,
)}

${section("PROJECT KNOWLEDGE (use only when relevant)", input.knowledge)}

${section(
  "CONVERSATION HISTORY (chronological, previous messages)",
  historyLines,
)}

CURRENT CLIENT MESSAGE
This is the exact latest incoming message. Reply to this message, not to an older message in the history.

<current_client_message>
${input.conversation.latestInboundMessage}
</current_client_message>

${instructions}

Before returning the JSON, apply the final quality check from the system policy.

Return valid JSON only, using this structure:

{
  "reply": "The final natural, client-facing reply.",
  "messageType": "GREETING|QUESTION|STATUS_REQUEST|DEPLOYMENT_QUESTION|SECURITY_REQUEST|MULTIPLE_REQUESTS|OTHER",
  "confidence": "high|medium|low",
  "potentialTasks": [
    {
      "title": "Short, actionable task title",
      "description": "Clear description of the requested work"
    }
  ]
}`;
  },
};
