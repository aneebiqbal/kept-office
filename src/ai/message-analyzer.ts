export interface MessageItem {
  id: string;
  type: MessageItemType;
  text: string;
  mustAddress: boolean;
  keywords: string[];
}

export type MessageItemType =
  | "access_update"
  | "page_change"
  | "form_field"
  | "data_mapping"
  | "validation_change"
  | "pr_update"
  | "reminder_logic"
  | "deployment"
  | "qa_requirement"
  | "status_question"
  | "deadline"
  | "constraint"
  | "permission"
  | "general_request";

export interface AnalysisResult {
  items: MessageItem[];
  complexity: "simple" | "moderate" | "complex";
  requiresChecklist: boolean;
  messageType: string;
}

const ITEM_PATTERNS: Array<{ type: MessageItemType; patterns: RegExp[]; mustAddress: boolean }> = [
  { type: "access_update", patterns: [/admin\s*access/i, /access\s*(is\s*)?(now\s*)?available/i, /you\s*have\s.*access/i, /permission\s*granted/i, /role\s*changed?/i], mustAddress: true },
  { type: "page_change", patterns: [/update\s.*page/i, /add\s.*section/i, /change\s.*page/i, /privacy\s*(page|section|policy)/i, /terms\s*(page|section)?/i, /footer/i, /copyright/i, /header/i], mustAddress: true },
  { type: "form_field", patterns: [/add\s.*field/i, /new\s*field/i, /form\s*field/i, /input\s*field/i, /expiration\s*date/i, /registration.*expiry/i, /required\s*field/i, /email\s*field/i, /password\s*reset/i], mustAddress: true },
  { type: "data_mapping", patterns: [/map\s.*to/i, /mapping/i, /field.*map/i, /database\s*field/i, /column/i, /session\s*timeout/i, /rate\s*limit/i], mustAddress: true },
  { type: "validation_change", patterns: [/can'?t\s*be\s*optional/i, /make\s.*required/i, /put\s.*back\s*to\s*required/i, /required\s*validation/i, /optional\s*fields?\s*(are\s*)?fine/i, /validation/i, /form\s*validation/i], mustAddress: true },
  { type: "pr_update", patterns: [/PR/i, /pull\s*request/i, /camelCase\s*(fix)?/i, /put\s.*back/i], mustAddress: true },
  { type: "reminder_logic", patterns: [/reminder/i, /expiration\s*reminder/i, /warning/i, /notice/i, /day\s*before/i, /7.*day/i, /week\s*before/i, /same[\s-]?day/i, /expire/i, /flow/i], mustAddress: true },
  { type: "deployment", patterns: [/deploy/i, /live/i, /production/i, /staging/i, /merge/i, /verified/i], mustAddress: true },
  { type: "qa_requirement", patterns: [/QA/i, /test/i, /verify/i, /review/i, /credential/i], mustAddress: false },
  { type: "status_question", patterns: [/status/i, /update/i, /where\s*are\s*we/i, /progress/i, /done/i, /complete/i], mustAddress: true },
  { type: "deadline", patterns: [/by\s*(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i, /tomorrow/i, /today/i, /ASAP/i, /soon/i, /deadline/i, /EOD/i, /by\s*friday/i], mustAddress: true },
  { type: "constraint", patterns: [/do\s*not/i, /don'?t/i, /can'?t/i, /cannot/i, /must\s*not/i, /never/i, /only\s*send/i, /don'?t\s*break/i], mustAddress: true },
  { type: "permission", patterns: [/can\s*you/i, /could\s*you/i, /would\s*you/i, /please/i], mustAddress: false },
  { type: "general_request", patterns: [/fix\s.*bug/i, /add\s.*feature/i, /implement/i, /build/i, /create/i, /export/i, /import/i, /track/i, /analytic/i], mustAddress: true },
];

export function analyzeClientMessage(message: string, messageType: string): AnalysisResult {
  const text = message.trim();
  const sentences = text.split(/[.!?\n]+/).map((s) => s.trim()).filter((s) => s.length > 3);
  const items: MessageItem[] = [];
  const seenIds = new Set<string>();

  for (const sentence of sentences) {
    let matchedInSentence = false;
    for (const patternDef of ITEM_PATTERNS) {
      if (patternDef.patterns.some((p) => p.test(sentence))) {
        const id = makeItemId(sentence, patternDef.type);
        if (!seenIds.has(id)) {
          seenIds.add(id);
          items.push({
            id,
            type: patternDef.type,
            text: sentence,
            mustAddress: patternDef.mustAddress,
            keywords: extractKeywords(sentence),
          });
        }
        matchedInSentence = true;
      }
    }
    if (!matchedInSentence && sentence.length > 10 && !isGreeting(sentence)) {
      const id = `general-${items.length}`;
      if (!seenIds.has(id)) {
        seenIds.add(id);
        items.push({
          id,
          type: "general_request",
          text: sentence,
          mustAddress: true,
          keywords: extractKeywords(sentence),
        });
      }
    }
  }

  if (items.length === 0 && text.length > 10 && messageType !== "GREETING") {
    items.push({
      id: "general-0",
      type: "general_request",
      text: text.slice(0, 100),
      mustAddress: true,
      keywords: extractKeywords(text),
    });
  }

  const complexity: AnalysisResult["complexity"] =
    items.length >= 4 ? "complex" : items.length >= 2 ? "moderate" : "simple";

  return {
    items,
    complexity,
    requiresChecklist: items.length >= 3,
    messageType,
  };
}

function makeItemId(sentence: string, type: string): string {
  const words = sentence.toLowerCase().replace(/[^a-z0-9\s]/g, "").split(/\s+/).filter((w) => w.length > 3).slice(0, 2);
  return `${type}-${words.join("-") || "item"}`;
}

function isGreeting(sentence: string): boolean {
  return /^(hi|hello|hey|good\s*(morning|afternoon|evening)|greetings|howdy|thanks|thank you|dear)\b/i.test(sentence.trim());
}

function extractKeywords(text: string): string[] {
  const lower = text.toLowerCase();
  const techTerms = lower.match(/[a-z][a-z0-9_]+/g) || [];
  const stopWords = new Set(["the", "and", "that", "this", "with", "from", "have", "will", "can", "you", "your", "are", "was", "been", "for", "but", "not", "all", "can", "had", "her", "one", "our", "out", "day", "get", "has", "him", "his", "how", "its", "may", "new", "now", "old", "see", "two", "who", "boy", "did", "she", "use", "way", "too", "any", "say", "she", "try", "way", "also", "back", "been", "call", "come", "each", "find", "first", "give", "here", "just", "know", "like", "long", "look", "made", "make", "many", "more", "most", "much", "must", "name", "need", "next", "only", "over", "part", "said", "same", "some", "still", "such", "take", "than", "them", "then", "these", "thing", "think", "time", "very", "want", "well", "what", "when", "work", "would", "year", "while"]);
  return [...new Set(techTerms.filter((w) => !stopWords.has(w) && w.length > 3))].slice(0, 5);
}
