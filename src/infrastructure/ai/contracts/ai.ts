import type { ClaimClass } from "@/domain/types";
import type {
  ClientReplyPromptClient,
  ClientReplyPromptTask,
  ClientReplyPromptCommitment,
  ClientReplyPromptConversation,
} from "@/ai/prompts/client-reply-v7";

export interface ClaimFlagDraft {
  claim: string;
  class: ClaimClass;
  evidenceFound: boolean;
  evidenceRefs: string[];
}

/**
 * Structured reply-generation input. This is the stable contract between
 * context retrieval and the writing prompt. It intentionally contains no
 * employee communication profile.
 */
export interface DraftReplyInput {
  client: ClientReplyPromptClient;
  project: { name: string; description: string | null };
  facts: string[];
  tasks: ClientReplyPromptTask[];
  commitments: ClientReplyPromptCommitment[];
  evidence: string[];
  knowledge: string[];
  conversation: ClientReplyPromptConversation;
  instructions?: string;
  messageType?: string;
  coverageItems?: Array<{ id: string; text: string; type: string }>;
}

export interface PotentialTaskSuggestion {
  title: string;
  description: string;
}

export interface DraftReplyResult {
  draftText: string;
  claimFlags: ClaimFlagDraft[];
  messageType?: string;
  confidence?: string;
  commitments?: Array<{ text: string; dueAt: string | null; sourcePhrase: string }>;
  relatedTaskIds?: string[];
  suggestedTasks?: Array<{ title: string; reason: string }>;
  /**
   * Actionable work identified in the latest client message. These are
   * unapproved suggestions: they are only persisted/created when an employee
   * explicitly creates a task through the existing task flow.
   */
  potentialTasks?: PotentialTaskSuggestion[];
}

export interface ClaimSafetyInput {
  draftText: string;
  projectFacts: string[];
}

export interface ClaimSafetyResult {
  flags: ClaimFlagDraft[];
}

export interface CommitmentExtractInput {
  replyText: string;
  projectName: string;
}

export interface CommitmentCandidate {
  text: string;
  dueAt: string | null;
  sourcePhrase: string;
}

export interface CommitmentExtractResult {
  commitments: CommitmentCandidate[];
}

export interface DayCloseAssistInput {
  taskTitle: string;
  recentUpdates: Array<{ choice: string; note: string | null }>;
  projectFacts: string[];
}

export interface DayCloseAssistResult {
  suggestion: string;
  aiSuggested: boolean;
}

export interface SuggestTasksInput {
  projectId: string;
  projectName: string;
  source: "client_message" | "weekly_plan";
  clientMessage?: string;
  activeTasks: Array<{ id: string; title: string; status: string; assigneeName?: string }>;
  knowledge: Array<{ topic: string; content: string }>;
  recentClientMessages?: string[];
}

export interface TaskSuggestion {
  title: string;
  reason: string;
  relatedTaskId: string | null;
  relatedTaskTitle: string | null;
}

export interface SuggestTasksResult {
  suggestions: TaskSuggestion[];
}

export interface ProjectBriefInput {
  projectName: string;
  projectFacts: string[];
  activeTasks: string[];
  openCommitments: string[];
  blockers: string[];
  team: Array<{ name: string; role: string }>;
  recentActivity: string[];
  knowledge: string[];
}

export interface ProjectBriefResult {
  brief: string;
  generatedAt: string;
}

export interface WeeklyPlanInput {
  projectName: string;
  activeProjects: Array<{
    name: string;
    activeTasks: string[];
    openCommitments: string[];
    blockers: string[];
    knowledge: string[];
  }>;
  people: Array<{ id: string; name: string; role: string }>;
  lastWeekUnfinished: string[];
}

export interface WeeklyPlanResult {
  suggestions: Array<{
    projectId?: string;
    title: string;
    reason: string;
    suggestedAssignee?: string;
    priority: "high" | "medium" | "low";
  }>;
}

export interface QaChecklistInput {
  taskTitle: string;
  projectName: string;
  projectFacts: string[];
  knowledge: string[];
  recentChanges: string[];
}

export interface QaChecklistResult {
  items: string[];
}

export interface EscalationReminderInput {
  taskTitle: string;
  escalationLevel: string;
  reason: string;
  detail: string;
  assignedAt: string;
  seenAt: string | null;
  startedAt: string | null;
  lastUpdateAt: string | null;
  dueAt: string | null;
  blockerDescription: string | null;
  projectName: string;
  developerName: string;
  commitmentText: string | null;
}

export interface EscalationReminderResult {
  message: string;
}

export interface EscalationBriefInput {
  items: Array<{
    taskTitle: string;
    escalationLevel: string;
    reason: string;
    detail: string;
    assigneeName: string;
    projectName: string;
  }>;
  scope: "admin" | "team_lead";
}

export interface EscalationBriefResult {
  brief: string;
}

export interface TaskRescueInput {
  taskTitle: string;
  context: string;
  latestUpdate: string | null;
  blocker: string | null;
  qaFeedback: string | null;
  projectFacts: string[];
  recentClientMessages: string[];
}

export interface TaskRescueResult {
  suggestions: string[];
}

export interface AiService {
  draftClientReply(input: DraftReplyInput): Promise<DraftReplyResult>;
  checkClaimSafety(input: ClaimSafetyInput): Promise<ClaimSafetyResult>;
  extractCommitments(input: CommitmentExtractInput): Promise<CommitmentExtractResult>;
  suggestDayCloseUpdate(input: DayCloseAssistInput): Promise<DayCloseAssistResult>;
  suggestTasks(input: SuggestTasksInput): Promise<SuggestTasksResult>;
  generateProjectBrief(input: ProjectBriefInput): Promise<ProjectBriefResult>;
  generateWeeklyPlan(input: WeeklyPlanInput): Promise<WeeklyPlanResult>;
  generateQaChecklist(input: QaChecklistInput): Promise<QaChecklistResult>;
  generateEscalationReminder(input: EscalationReminderInput): Promise<EscalationReminderResult>;
  generateEscalationBrief(input: EscalationBriefInput): Promise<EscalationBriefResult>;
  generateTaskRescue(input: TaskRescueInput): Promise<TaskRescueResult>;
}
