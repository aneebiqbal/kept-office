import type { ExtractedArchive, ExtractedFile } from "@/lib/safe-import/zip-text";
import { normalizeKnowledgeTopic, type KnowledgeTopic } from "@/domain/knowledge/knowledge";
import type { AiExecutor } from "@/infrastructure/ai/router";

/**
 * The importer answers ONE question: "What do we know about this project?"
 *
 * It never decides what the team must do. Pending work, historical blockers and
 * historical commitments are extracted as *knowledge* (context only). Suggested
 * work items are surfaced for admin review but are never created as tasks.
 */
export interface ExtractedData {
  facts?: Array<{ fact: string; type: string; confidence: number; source?: string; sources?: string[] }>;
  knowledgeEntries?: Array<{ topic: string; content: string; source?: string; sources?: string[] }>;
  suggestedWork?: Array<{ title: string; reason: string; source?: string }>;
  clientContext?: Record<string, string>;
  /** Repository-mode only: what this group of files is and does. */
  summary?: string;
  /** Repository-mode only: components/modules found in this group. */
  modules?: Array<{ name: string; responsibility?: string; files?: string[] }>;
}

export interface ExtractOptions {
  /**
   * `documents` (default) preserves the original handover-document behaviour.
   * `repository` analyses a group of software files: it suppresses raw
   * per-file dumps and asks for module/architecture understanding instead.
   */
  mode?: "documents" | "repository";
  /** Human-readable label for the group being analysed. */
  unitLabel?: string;
}

const MAX_PENDING_SUGGESTIONS = 12;
const EMPTY_EXTRACTED: ExtractedData = {
  facts: [],
  knowledgeEntries: [],
  suggestedWork: [],
  clientContext: {},
};

export async function extractStructuredData(
  archive: ExtractedArchive | string,
  _orgId: string,
  executor?: AiExecutor,
  options?: ExtractOptions,
): Promise<ExtractedData> {
  const pack = typeof archive === "string"
    ? { text: archive, files: [] as ExtractedFile[] }
    : archive;

  const repositoryMode = options?.mode === "repository";
  const fromFiles = repositoryMode ? EMPTY_EXTRACTED : fromSourceFiles(pack);
  const fromText = repositoryMode ? EMPTY_EXTRACTED : deterministicExtraction(pack.text);

  let fromAi: ExtractedData = {};
  // AI extraction always goes through the organisation-aware executor supplied
  // by the caller. There is no direct provider client or environment fallback.
  if (executor && !process.env.VITEST && pack.text.trim().length > 40) {
    try {
      const prompt = repositoryMode
        ? buildRepositoryPrompt(pack, options?.unitLabel)
        : buildImportPrompt(pack.text);
      const result = await executor.generateStructured<ExtractedData>("PROJECT_IMPORT_FILE", prompt);
      fromAi = result.data ?? {};
    } catch {
      fromAi = {};
    }
  }

  return mergeExtracted(fromFiles, fromText, fromAi);
}

/**
 * Repository-mode prompt. Unlike `buildImportPrompt`, it asks for meaning
 * (modules, responsibilities, workflows, APIs, data model, decisions) rather
 * than raw document extraction, and requires file attribution for every entry.
 */
function buildRepositoryPrompt(pack: ExtractedArchive, unitLabel?: string): string {
  const paths = pack.files.map((file) => file.path);
  return [
    "You extract project knowledge from one group of files in a software project.",
    "Infer meaning from repository context: what this group is for, which modules/components it contains, how the files relate, and what architecture they imply.",
    "Return JSON only with: summary (one paragraph describing this group), modules: [{name, responsibility, files: [paths]}], knowledgeEntries: [{topic, content, source?, sources?: [paths]}], facts: [{fact, type, confidence, source?, sources?: [paths]}], suggestedWork: [{title, reason, source?}].",
    "Rules: attribute every knowledge entry and fact to the exact supporting file path(s) in source/sources; describe responsibilities, workflows, business logic, APIs/integrations, authentication/permissions, database entities and relationships, dependencies and architectural decisions; never store raw code as knowledge; do not invent functionality or decisions the files do not support; omit generic templates and boilerplate.",
    unitLabel ? `GROUP: ${unitLabel}` : "",
    paths.length > 0 ? `FILES IN THIS GROUP: ${paths.join(", ")}` : "",
    "",
    pack.text.slice(0, 60000),
  ].join("\n");
}

function buildImportPrompt(text: string): string {
  return [
    "You extract project knowledge from original project documents. You do NOT create work. Use only the document text. Reply with JSON only.",
    `Read the original files below and extract everything we KNOW about this project. Return JSON with: facts: [{fact, type, confidence}], knowledgeEntries: [{topic, content, source?}], suggestedWork: [{title, reason, source?}], clientContext: {description?, client?, stack?}.`,
    text.slice(0, 60000),
  ].join("\n\n");
}

function fromSourceFiles(archive: ExtractedArchive): ExtractedData {
  const knowledgeEntries = archive.files
    .filter((file) => file.extracted && file.text.trim().length > 20)
    .map((file) => ({
      topic: topicFromPath(file.path),
      content: file.text.trim().slice(0, 8000),
      source: file.path,
    }));

  const first = archive.files.find((file) => file.extracted && file.text.trim().length > 40);
  const preview = (first?.text ?? archive.text).replace(/\s+/g, " ").trim().slice(0, 280);

  return {
    facts: preview
      ? [{ fact: preview, type: "source", confidence: 90 }]
      : [],
    knowledgeEntries,
    clientContext: first
      ? { description: preview, sourceFile: first.path }
      : {},
  };
}

function topicFromPath(path: string): string {
  const name = path.split("/").pop() ?? path;
  const base = name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim() || path;
  return normalizeKnowledgeTopic(base);
}

function deterministicExtraction(text: string): ExtractedData {
  const data: ExtractedData = {
    facts: [],
    knowledgeEntries: [],
    suggestedWork: [],
    clientContext: {},
  };

  const lines = text.split(/\r?\n/);
  let currentSection = "";
  let currentSectionTopic: KnowledgeTopic | null = null;

  const pendingWork: string[] = [];
  const historicalBlockers: string[] = [];
  const historicalCommitments: string[] = [];
  const decisions: string[] = [];
  const prReferences: string[] = [];

  const sectionTopic = (section: string): KnowledgeTopic | null => {
    const s = section.toLowerCase();
    if (/pending|todo|to-do|next steps|remaining|unfinished/.test(s)) return "pending_work";
    if (/blocker|blocked|waiting/.test(s)) return "historical_blockers";
    if (/commit|promise|deadline|due/.test(s)) return "historical_commitments";
    if (/decision|decided|agreed/.test(s)) return "decisions";
    if (/pr |pull request|merge|commit history/.test(s)) return "pr_history";
    if (/architecture|tech stack|stack|setup/.test(s)) return "architecture";
    if (/deploy|staging|production|environment/.test(s)) return "deployment";
    if (/qa|test/.test(s)) return "qa";
    if (/requirement|scope/.test(s)) return "requirements";
    if (/risk|issue|bug/.test(s)) return "known_issues";
    if (/client|contact|history/.test(s)) return "client_history";
    if (/milestone|timeline/.test(s)) return "milestones";
    if (/meeting|call|notes?/.test(s)) return "meetings";
    return null;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("--- FILE:")) {
      if (trimmed.startsWith("--- FILE:")) {
        currentSection = trimmed.replace(/^--- FILE:\s*/, "").replace(/\s+---$/, "");
        currentSectionTopic = null;
      }
      continue;
    }

    const heading = trimmed.match(/^#{1,3}\s+(.+)/) || trimmed.match(/^([A-Z][A-Za-z0-9 /&-]{3,60})$/);
    if (heading && !trimmed.includes(".") && trimmed.length < 80) {
      currentSection = (heading[1] ?? trimmed).trim();
      currentSectionTopic = sectionTopic(currentSection);
      continue;
    }

    const bullet = trimmed.replace(/^[-*•]\s+/, "").replace(/^\d+[.)]\s+/, "");
    const isBullet = bullet !== trimmed;
    const section = currentSection.toLowerCase();
    const topic = currentSectionTopic ?? sectionTopic(section);

    if (topic === "pending_work" || /^(pending|todo|to-do|next)[:\s]/i.test(trimmed)) {
      if (isBullet || /^(pending|todo|next)/i.test(trimmed)) {
        const item = bullet.replace(/^(pending|todo|to-do|next steps?)[:\s]*/i, "").trim();
        if (item.length > 3) pendingWork.push(item);
        continue;
      }
    }

    if (topic === "historical_blockers" || /^(blocked|blocker|waiting)[:\s]/i.test(trimmed)) {
      if (isBullet || /^(blocked|blocker|waiting)/i.test(trimmed)) {
        historicalBlockers.push(bullet.replace(/^(blocked|blocker|waiting|blocked on)[:\s]*/i, "").trim());
        continue;
      }
    }

    if (topic === "historical_commitments" || /^(commitment|promised|will deliver)[:\s]/i.test(trimmed)) {
      if (isBullet || /^(commitment|promised)/i.test(trimmed)) {
        historicalCommitments.push(bullet.replace(/^(commitment|promised|will deliver)[:\s]*/i, "").trim());
        continue;
      }
    }

    if (topic === "decisions" || trimmed.match(/^(decided|decision|agreed|resolution)[:\s]/i)) {
      if (isBullet || trimmed.match(/^(decided|decision|agreed)/i)) {
        decisions.push(bullet.replace(/^(decided|decision|agreed|resolution)[:\s]*/i, "").trim());
        continue;
      }
    }

    const prMatch = trimmed.match(/#(\d{1,5})/);
    if (prMatch && /pr|pull request|merge/i.test(trimmed)) {
      prReferences.push(trimmed);
    }
  }

  // Pending work mentioned in documents → knowledge + suggestions (admin decides)
  if (pendingWork.length > 0) {
    data.knowledgeEntries?.push({
      topic: "pending_work",
      content: `Pending work mentioned:\n${pendingWork.map((p) => `- ${p}`).join("\n")}`,
    });
    data.suggestedWork = pendingWork.slice(0, MAX_PENDING_SUGGESTIONS).map((item) => ({
      title: item.slice(0, 160),
      reason: "Mentioned as pending work in imported documents",
      source: "import",
    }));
  }

  if (historicalBlockers.length > 0) {
    data.knowledgeEntries?.push({
      topic: "historical_blockers",
      content: `Historical blockers mentioned:\n${historicalBlockers.map((b) => `- ${b}`).join("\n")}`,
    });
  }

  if (historicalCommitments.length > 0) {
    data.knowledgeEntries?.push({
      topic: "historical_commitments",
      content: `Historical commitments mentioned:\n${historicalCommitments.map((c) => `- ${c}`).join("\n")}`,
    });
  }

  if (decisions.length > 0) {
    data.knowledgeEntries?.push({
      topic: "decisions",
      content: `Decisions:\n${decisions.map((d) => `- ${d}`).join("\n")}`,
    });
  }

  if (prReferences.length > 0) {
    data.knowledgeEntries?.push({
      topic: "pr_history",
      content: `PR/merge references:\n${prReferences.map((p) => `- ${p}`).join("\n")}`,
    });
  }

  // Section-based knowledge entries
  for (const line of lines) {
    const headingMatch = line.match(/^#{1,3}\s+(.+)/);
    if (headingMatch) {
      const content = extractSectionContent(lines, line);
      if (content.length > 20) {
        data.knowledgeEntries?.push({
          topic: normalizeKnowledgeTopic(headingMatch[1].trim()),
          content: content.slice(0, 4000),
        });
      }
    }
  }

  return cap(data);
}

function extractSectionContent(lines: string[], headingLine: string): string {
  const headingIdx = lines.indexOf(headingLine);
  if (headingIdx === -1) return "";
  const contentLines: string[] = [];
  for (let i = headingIdx + 1; i < lines.length; i += 1) {
    if (lines[i].match(/^#{1,3}\s+/)) break;
    if (lines[i].startsWith("--- FILE:")) break;
    contentLines.push(lines[i]);
  }
  return contentLines.join("\n").trim();
}

function mergeExtracted(...packs: ExtractedData[]): ExtractedData {
  const merged: ExtractedData = {
    facts: [],
    knowledgeEntries: [],
    suggestedWork: [],
    clientContext: {},
  };

  for (const pack of packs) {
    merged.facts?.push(...(pack.facts ?? []));
    merged.knowledgeEntries?.push(...(pack.knowledgeEntries ?? []));
    merged.suggestedWork?.push(...(pack.suggestedWork ?? []));
    merged.clientContext = { ...merged.clientContext, ...pack.clientContext };
    if (!merged.summary && pack.summary?.trim()) merged.summary = pack.summary.trim();
    for (const item of pack.modules ?? []) {
      const name = item.name?.trim();
      if (!name || merged.modules?.some((row) => row.name.toLowerCase() === name.toLowerCase())) continue;
      merged.modules = [...(merged.modules ?? []), { name, responsibility: item.responsibility, files: item.files }];
    }
  }

  merged.facts = uniqueBy(merged.facts, (item) => item.fact.toLowerCase());
  merged.knowledgeEntries = uniqueBy(
    merged.knowledgeEntries,
    (item) => `${(item.sources ?? []).slice().sort().join(",")}:${item.source ?? ""}:${item.topic}`.toLowerCase(),
  );
  merged.suggestedWork = uniqueBy(merged.suggestedWork, (item) => item.title.toLowerCase());
  return cap(merged);
}

function uniqueBy<T>(items: T[] | undefined, key: (item: T) => string): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items ?? []) {
    const id = key(item).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    result.push(item);
  }
  return result;
}

function cap(data: ExtractedData): ExtractedData {
  return {
    ...data,
    facts: data.facts?.slice(0, 40),
    knowledgeEntries: data.knowledgeEntries?.slice(0, 60),
    suggestedWork: data.suggestedWork?.slice(0, 12),
    modules: data.modules?.slice(0, 20),
  };
}
