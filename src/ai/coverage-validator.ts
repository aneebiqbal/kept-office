import type { MessageItem } from "./message-analyzer";

export interface CoverageResult {
  covered: string[];
  missing: string[];
  score: number;
  isComplete: boolean;
}

export function validateCoverage(replyText: string, items: MessageItem[]): CoverageResult {
  if (items.length === 0) {
    return { covered: [], missing: [], score: 1, isComplete: true };
  }

  const requiredItems = items.filter((i) => i.mustAddress);
  if (requiredItems.length === 0) {
    return { covered: [], missing: [], score: 1, isComplete: true };
  }

  const reply = replyText.toLowerCase();
  const covered: string[] = [];
  const missing: string[] = [];

  for (const item of requiredItems) {
    const isCovered = checkItemCoverage(reply, item);
    if (isCovered) {
      covered.push(item.id);
    } else {
      missing.push(item.id);
    }
  }

  const score = requiredItems.length > 0 ? covered.length / requiredItems.length : 1;

  return {
    covered,
    missing,
    score,
    isComplete: missing.length === 0,
  };
}

function checkItemCoverage(reply: string, item: MessageItem): boolean {
  const replyWords = new Set(reply.split(/[\s,;.!?()]+/).filter((w) => w.length > 2));

  const keywordMatches = item.keywords.filter((kw) => {
    if (reply.includes(kw)) return true;
    for (const word of replyWords) {
      if (word.includes(kw) || kw.includes(word)) return true;
    }
    return false;
  });

  const keywordCoverage = item.keywords.length > 0
    ? keywordMatches.length / item.keywords.length
    : 0;

  const typeCovered = checkTypeSpecificCoverage(reply, item.type);

  return keywordCoverage >= 0.4 || typeCovered;
}

function checkTypeSpecificCoverage(reply: string, type: string): boolean {
  switch (type) {
    case "access_update":
      return /admin|access|permission|section/i.test(reply);
    case "page_change":
      return /page|privacy|section|update/i.test(reply);
    case "form_field":
      return /field|form|add|fluent/i.test(reply);
    case "data_mapping":
      return /map|mapping|field.*to/i.test(reply);
    case "validation_change":
      return /required|optional|validation/i.test(reply);
    case "pr_update":
      return /pr|pull|request|merge|camel/i.test(reply);
    case "reminder_logic":
      return /reminder|expir|warning|notice|flow|7.*day|week/i.test(reply);
    case "deployment":
      return /deploy|live|verif|merge/i.test(reply);
    case "status_question":
      return /status|progress|update|track/i.test(reply);
    case "deadline":
      return /by|when|soon|ready/i.test(reply);
    case "constraint":
      return /won'?t|don'?t|only|secure|variable/i.test(reply);
    case "permission":
      return /will|going to|ll|plan/i.test(reply);
    case "general_request":
      return reply.length > 20;
    default:
      return false;
  }
}
