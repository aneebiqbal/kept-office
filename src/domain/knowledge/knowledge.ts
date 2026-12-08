/**
 * Canonical knowledge topics for imported project knowledge.
 * Everything imported from a ZIP is context only — none of it is work.
 */
export const KNOWLEDGE_TOPICS = [
  "overview",
  "architecture",
  "client_history",
  "decisions",
  "completed_work",
  "pr_history",
  "requirements",
  "qa",
  "deployment",
  "historical_blockers",
  "historical_commitments",
  "pending_work",
  "milestones",
  "meetings",
  "risks",
  "known_issues",
  "technical_context",
  "next_steps",
  "urls",
  "repositories",
  "environments",
  "notes",
] as const;

export type KnowledgeTopic = (typeof KNOWLEDGE_TOPICS)[number];

export const KNOWLEDGE_TOPIC_LABELS: Record<KnowledgeTopic, string> = {
  overview: "Overview",
  architecture: "Architecture",
  client_history: "Client History",
  decisions: "Decisions",
  completed_work: "Completed Work",
  pr_history: "PR History",
  requirements: "Requirements",
  qa: "QA",
  deployment: "Deployment",
  historical_blockers: "Historical Blockers",
  historical_commitments: "Historical Commitments",
  pending_work: "Pending Work Mentioned",
  milestones: "Milestones",
  meetings: "Meetings",
  risks: "Risks",
  known_issues: "Known Issues",
  technical_context: "Technical Context",
  next_steps: "Next Steps",
  urls: "Useful URLs",
  repositories: "Repositories",
  environments: "Environments",
  notes: "Notes",
};

export interface ImportedKnowledge {
  id: string;
  orgId: string;
  projectId: string;
  importId: string | null;
  topic: string;
  content: string;
  sourceFile: string | null;
  tags: string[];
  createdAt: Date;
}

export interface NewImportedKnowledge {
  orgId: string;
  projectId: string;
  importId?: string | null;
  topic: string;
  content: string;
  sourceFile?: string | null;
  tags?: string[];
}

export function normalizeKnowledgeTopic(topic: string): KnowledgeTopic {
  const normalized = topic.toLowerCase().replace(/[\s-]+/g, "_").trim() as KnowledgeTopic;
  if ((KNOWLEDGE_TOPICS as readonly string[]).includes(normalized)) return normalized;
  const aliases: Record<string, KnowledgeTopic> = {
    "client": "client_history",
    "client_messages": "client_history",
    "client_context": "client_history",
    "history": "client_history",
    "blockers": "historical_blockers",
    "blocker": "historical_blockers",
    "commitments": "historical_commitments",
    "commitment": "historical_commitments",
    "completed": "completed_work",
    "previous_work": "completed_work",
    "prs": "pr_history",
    "pull_requests": "pr_history",
    "commits": "pr_history",
    "setup": "technical_context",
    "tech": "technical_context",
    "bugs": "known_issues",
    "issues": "known_issues",
    "links": "urls",
    "repos": "repositories",
    "repository": "repositories",
    "env": "environments",
    "environment": "environments",
    "todo": "pending_work",
    "todos": "pending_work",
    "pending": "pending_work",
    "open_work": "pending_work",
    "handover": "notes",
    "general": "notes",
  };
  return aliases[normalized] ?? "notes";
}
