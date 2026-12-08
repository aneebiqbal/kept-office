export type MessageType =
  | "GREETING"
  | "SMALL_TALK"
  | "QUESTION"
  | "STATUS_REQUEST"
  | "BUG_REPORT"
  | "FEATURE_REQUEST"
  | "SCOPE_CHANGE"
  | "DEADLINE_QUESTION"
  | "DEPLOYMENT_QUESTION"
  | "ACCESS_REQUEST"
  | "SECURITY_REQUEST"
  | "TECHNICAL_QUESTION"
  | "FEEDBACK"
  | "COMPLAINT"
  | "URGENT_ISSUE"
  | "MULTIPLE_REQUESTS"
  | "FOLLOW_UP"
  | "OTHER";

export interface ClassificationResult {
  messageType: MessageType;
  confidence: "high" | "medium" | "low";
  requiresTaskSuggestion: boolean;
  requiresCommitmentCheck: boolean;
  requiresClaimCheck: boolean;
}

const CLASSIFICATION_RULES: Record<MessageType, { requiresTask: boolean; requiresCommitment: boolean; requiresClaim: boolean }> = {
  GREETING: { requiresTask: false, requiresCommitment: false, requiresClaim: false },
  SMALL_TALK: { requiresTask: false, requiresCommitment: false, requiresClaim: false },
  QUESTION: { requiresTask: false, requiresCommitment: false, requiresClaim: true },
  STATUS_REQUEST: { requiresTask: false, requiresCommitment: false, requiresClaim: true },
  BUG_REPORT: { requiresTask: true, requiresCommitment: false, requiresClaim: true },
  FEATURE_REQUEST: { requiresTask: true, requiresCommitment: false, requiresClaim: false },
  SCOPE_CHANGE: { requiresTask: true, requiresCommitment: false, requiresClaim: false },
  DEADLINE_QUESTION: { requiresTask: false, requiresCommitment: false, requiresClaim: true },
  DEPLOYMENT_QUESTION: { requiresTask: false, requiresCommitment: false, requiresClaim: true },
  ACCESS_REQUEST: { requiresTask: true, requiresCommitment: false, requiresClaim: false },
  SECURITY_REQUEST: { requiresTask: false, requiresCommitment: false, requiresClaim: false },
  TECHNICAL_QUESTION: { requiresTask: false, requiresCommitment: false, requiresClaim: true },
  FEEDBACK: { requiresTask: false, requiresCommitment: false, requiresClaim: false },
  COMPLAINT: { requiresTask: true, requiresCommitment: false, requiresClaim: true },
  URGENT_ISSUE: { requiresTask: true, requiresCommitment: false, requiresClaim: true },
  MULTIPLE_REQUESTS: { requiresTask: true, requiresCommitment: false, requiresClaim: true },
  FOLLOW_UP: { requiresTask: false, requiresCommitment: false, requiresClaim: true },
  OTHER: { requiresTask: false, requiresCommitment: false, requiresClaim: false },
};

const KEYWORD_HINTS: Array<{ type: MessageType; patterns: RegExp[] }> = [
  { type: "URGENT_ISSUE", patterns: [/urgent|emergency|critical|down|outage|blocking|ASAP|immediately/i] },
  { type: "BUG_REPORT", patterns: [/bug|broken|crash|error|fail|not working|doesn'?t work|issue|problem|loop|stuck|fix/i] },
  { type: "COMPLAINT", patterns: [/unacceptable|disappointed|frustrat|angry|upset|terrible|awful|worst|complaint|escalat/i] },
  { type: "SECURITY_REQUEST", patterns: [/security|encrypt|secure|password|key|token|secret|auth.*token|API.*key/i] },
  { type: "STATUS_REQUEST", patterns: [/status|update|where are we|how is|progress|done|complete|finish/i] },
  { type: "DEADLINE_QUESTION", patterns: [/when|deadline|by\s*(monday|tuesday|wednesday|thursday|friday|saturday|sunday)|tomorrow|today|EOD|ASAP|soon/i] },
  { type: "DEPLOYMENT_QUESTION", patterns: [/deploy|live|production|staging|release|environment|hosting|server/i] },
  { type: "FEATURE_REQUEST", patterns: [/add|implement|build|create|support|feature|new\s*(page|screen|function|capability)/i] },
  { type: "ACCESS_REQUEST", patterns: [/access|permission|credential|invite|role|admin|owner|member/i] },
  { type: "SCOPE_CHANGE", patterns: [/scope|change\s*request|additional|extra|more\s*work|beyond|out\s*of\s*scope/i] },
  { type: "DEADLINE_QUESTION", patterns: [/can\s*this\s*be\s*done|is\s*it\s*possible\s*to|timeline|ETA/i] },
  { type: "FOLLOW_UP", patterns: [/follow\s*up|any\s*luck|did\s*you\s*find|update\s*on|previously|earlier/i] },
  { type: "FEEDBACK", patterns: [/feedback|review|looks\s*great|nice\s*job|good\s*work|well\s*done|thank/i] },
  { type: "SMALL_TALK", patterns: [/how\s*are\s*you|weather|weekend|holiday|thanks\s*for\s*the\s*update/i] },
  { type: "GREETING", patterns: [/^(hi|hello|hey|good\s*(morning|afternoon|evening)|greetings|howdy)\b/i, /^dear\s+\w+/i] },
];

export function classifyMessageLocal(message: string): ClassificationResult {
  const text = message.trim();

  if (text.length === 0) {
    return { messageType: "OTHER", confidence: "low", requiresTaskSuggestion: false, requiresCommitmentCheck: false, requiresClaimCheck: false };
  }

  for (const hint of KEYWORD_HINTS) {
    if (hint.patterns.some((p) => p.test(text))) {
      const rules = CLASSIFICATION_RULES[hint.type];
      return {
        messageType: hint.type,
        confidence: "medium",
        requiresTaskSuggestion: rules.requiresTask,
        requiresCommitmentCheck: rules.requiresCommitment,
        requiresClaimCheck: rules.requiresClaim,
      };
    }
  }

  if (text.endsWith("?") || text.includes("?")) {
    return { messageType: "QUESTION", confidence: "low", requiresTaskSuggestion: false, requiresCommitmentCheck: false, requiresClaimCheck: true };
  }

  return { messageType: "OTHER", confidence: "low", requiresTaskSuggestion: false, requiresCommitmentCheck: false, requiresClaimCheck: false };
}
