import type { AiExecutor } from "@/infrastructure/ai/router";
import type { KnowledgeSourceType } from "@/domain/knowledge/maintenance";
import { extractStructuredData, type ExtractedData } from "@/lib/safe-import/extract-data";
import { isTooLarge, shouldIgnorePath } from "@/lib/ingest/ignore-rules";

/**
 * Shared extraction engine for ZIP and GitHub sources.
 *
 * Source adapters are responsible for obtaining files. This module turns any
 * set of files into one structured understanding: filtered/normalised files,
 * boundary-preserving extraction groups, per-group AI extraction, and a final
 * project-level synthesis. Both adapters call `extractProjectUnderstanding`.
 */

export interface ExtractionFileInput {
  path: string;
  text: string;
  type?: string;
  size?: number;
  contentHash?: string;
  sourceType: KnowledgeSourceType;
  repositoryId?: string | null;
  repositoryOwner?: string | null;
  repositoryName?: string | null;
  branch?: string | null;
  blobSha?: string | null;
  commitSha?: string | null;
}

export interface PreparedFile extends Required<Pick<ExtractionFileInput, "path" | "text" | "sourceType">> {
  type: string;
  size: number;
  contentHash: string;
  repositoryId: string | null;
  repositoryOwner: string | null;
  repositoryName: string | null;
  branch: string | null;
  blobSha: string | null;
  commitSha: string | null;
}

export interface ExtractionUnit {
  key: string;
  label: string;
  files: PreparedFile[];
  truncatedFiles: string[];
}

export interface ExtractionResult {
  overview: string | null;
  facts: Array<{ fact: string; type: string; confidence: number; source?: string | null; sources?: string[] }>;
  knowledgeEntries: Array<{ topic: string; content: string; source?: string | null; sources?: string[] }>;
  suggestedWork: Array<{ title: string; reason: string; source?: string | null }>;
  modules: Array<{ name: string; responsibility?: string; files?: string[] }>;
  processedFiles: PreparedFile[];
  ignoredPaths: string[];
}

export const MAX_FILES = 60;
export const MAX_UNITS = 12;
export const MAX_UNIT_CHARS = 48_000;
export const MAX_UNIT_FILES = 10;
/** Leaves headroom inside the model's 60k prompt slice for headers/preamble. */
export const MAX_FILE_AI_CHARS = 58_000;

const HIGH_VALUE_FILES = new Set([
  "readme",
  "readme.md",
  "readme.txt",
  "contributing.md",
  "architecture.md",
  "package.json",
  "pyproject.toml",
  "cargo.toml",
  "go.mod",
  "gemfile",
  "composer.json",
  "tsconfig.json",
  "dockerfile",
  "docker-compose.yml",
  "docker-compose.yaml",
]);

const SOURCE_EXTENSIONS = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs", "py", "rb", "go", "rs", "java",
  "kt", "swift", "php", "cs", "cpp", "c", "h", "hpp", "vue", "svelte",
]);

/** Lower rank = more important. Used to prioritise manifests/docs/READMEs. */
export function rankSourcePath(path: string): number {
  const normalized = path.replace(/\\/g, "/");
  const fileName = normalized.split("/").pop()?.toLowerCase() ?? "";
  const extension = fileName.includes(".") ? fileName.split(".").pop() ?? "" : "";

  if (/^readme(\.|$)/.test(fileName)) return -1;
  if (HIGH_VALUE_FILES.has(fileName)) return 0;
  if (fileName === "license" || fileName === "licence" || fileName.startsWith("license.")) return 1;
  const firstSegment = normalized.split("/")[0]?.toLowerCase() ?? "";
  const inDocs = firstSegment === "docs" || firstSegment === "doc" || fileName.endsWith(".md") || fileName.endsWith(".mdx");
  if (inDocs) return 2;
  if (extension === "json" || extension === "yml" || extension === "yaml" || extension === "toml") return 3;
  if (SOURCE_EXTENSIONS.has(extension)) return 4;
  return 5;
}

/** Order candidate paths most-valuable-first (used before fetching contents). */
export function rankSourcePaths<T extends { path: string }>(candidates: T[]): T[] {
  return [...candidates].sort((a, b) => {
    const byRank = rankSourcePath(a.path) - rankSourcePath(b.path);
    if (byRank !== 0) return byRank;
    return a.path.localeCompare(b.path);
  });
}

function hashContent(value: string): string {
  let h = 5381;
  for (let i = 0; i < value.length; i += 1) {
    h = ((h << 5) + h + value.charCodeAt(i)) >>> 0;
  }
  return h.toString(16);
}

function extensionOf(path: string): string {
  const fileName = path.split("/").pop() ?? "";
  const dot = fileName.lastIndexOf(".");
  return dot > 0 ? fileName.slice(dot + 1).toLowerCase() : "";
}

/**
 * Filter, normalise, de-duplicate and prioritise adapter output. Files beyond
 * the per-run budget are simply not selected (they remain available to a later
 * sync through the adapter's own manifest).
 */
export function prepareExtractionFiles(inputs: ExtractionFileInput[]): {
  files: PreparedFile[];
  ignoredPaths: string[];
} {
  const ignoredPaths: string[] = [];
  const seen = new Set<string>();
  const prepared: PreparedFile[] = [];

  for (const input of inputs) {
    const path = input.path.replace(/\\/g, "/").replace(/^\.?\//, "");
    if (!path || seen.has(path)) continue;
    seen.add(path);

    const text = input.text ?? "";
    if (!text.trim()) {
      ignoredPaths.push(path);
      continue;
    }

    const size = input.size ?? Buffer.byteLength(text, "utf8");
    if (shouldIgnorePath(path) || isTooLarge(size)) {
      ignoredPaths.push(path);
      continue;
    }

    prepared.push({
      path,
      text,
      type: input.type ?? extensionOf(path),
      size,
      contentHash: input.contentHash ?? hashContent(text),
      sourceType: input.sourceType,
      repositoryId: input.repositoryId ?? null,
      repositoryOwner: input.repositoryOwner ?? null,
      repositoryName: input.repositoryName ?? null,
      branch: input.branch ?? null,
      blobSha: input.blobSha ?? null,
      commitSha: input.commitSha ?? null,
    });
  }

  prepared.sort((a, b) => {
    const byRank = rankSourcePath(a.path) - rankSourcePath(b.path);
    if (byRank !== 0) return byRank;
    return a.path.localeCompare(b.path);
  });

  return { files: prepared.slice(0, MAX_FILES), ignoredPaths };
}

function groupKey(path: string): string {
  const segments = path.split("/").filter(Boolean);
  if (segments.length <= 1) return "(project root)";
  const first = segments[0].toLowerCase();
  if (first === "docs" || first === "doc") return "docs";
  if (first === "test" || first === "tests" || first === "__tests__") return "tests";
  return segments[0];
}

/**
 * Group related files (same top-level directory/module) into whole-file units.
 * Files are never split mid-file to satisfy a character budget; a single file
 * larger than `MAX_FILE_AI_CHARS` is truncated at a line boundary instead.
 */
export function buildExtractionUnits(files: PreparedFile[]): ExtractionUnit[] {
  const groups = new Map<string, PreparedFile[]>();
  for (const file of files) {
    const key = groupKey(file.path);
    groups.set(key, [...(groups.get(key) ?? []), file]);
  }

  const units: ExtractionUnit[] = [];
  for (const [key, groupFiles] of groups) {
    let current: PreparedFile[] = [];
    let currentChars = 0;

    const flush = () => {
      if (current.length === 0) return;
      const truncatedFiles = current
        .filter((file) => file.text.length > MAX_FILE_AI_CHARS)
        .map((file) => file.path);
      units.push({ key, label: key, files: current, truncatedFiles });
      current = [];
      currentChars = 0;
    };

    for (const file of groupFiles) {
      const wouldExceed =
        current.length > 0 &&
        (currentChars + file.text.length > MAX_UNIT_CHARS || current.length >= MAX_UNIT_FILES);
      if (wouldExceed) flush();
      current.push(file);
      currentChars += file.text.length;
    }
    flush();
  }

  // Keep the highest-value groups when a very large repository produces too
  // many units. Groups are already ordered by their best-ranked file because
  // `files` is sorted by rank.
  return units.slice(0, MAX_UNITS);
}

/** Render a unit with explicit, preserved file boundaries and paths. */
export function formatExtractionUnit(unit: ExtractionUnit): string {
  return unit.files
    .map((file) => `--- FILE: ${file.path} ---\n${truncateForModel(file.text)}`)
    .join("\n\n");
}

function truncateForModel(text: string): string {
  if (text.length <= MAX_FILE_AI_CHARS) return text;
  const slice = text.slice(0, MAX_FILE_AI_CHARS);
  const lastLine = slice.lastIndexOf("\n");
  const body = lastLine > 0 ? slice.slice(0, lastLine) : slice;
  return `${body}\n... [file truncated for model context]`;
}

function emptyResult(files: PreparedFile[], ignoredPaths: string[]): ExtractionResult {
  return {
    overview: null,
    facts: [],
    knowledgeEntries: [],
    suggestedWork: [],
    modules: [],
    processedFiles: files,
    ignoredPaths,
  };
}

/**
 * Run the shared extraction pipeline.
 *
 * Stage A extracts each file group independently (boundary-preserving, with
 * file attribution). Stage B synthesises the overall project understanding
 * from those module-level results plus the file inventory.
 */
export async function extractProjectUnderstanding(
  inputs: ExtractionFileInput[],
  orgId: string,
  ai: AiExecutor,
  _options?: { sourceType?: KnowledgeSourceType },
): Promise<ExtractionResult> {
  const { files, ignoredPaths } = prepareExtractionFiles(inputs);
  if (files.length === 0) return emptyResult(files, ignoredPaths);

  const units = buildExtractionUnits(files);
  const knowledgeEntries: ExtractionResult["knowledgeEntries"] = [];
  const facts: ExtractionResult["facts"] = [];
  const suggestedWork: ExtractionResult["suggestedWork"] = [];
  const modules: ExtractionResult["modules"] = [];
  const summaries: string[] = [];

  const seenKnowledge = new Set<string>();
  const seenFacts = new Set<string>();

  const extractUnit = async (unit: ExtractionUnit): Promise<ExtractedData> => {
    const archive = {
      text: formatExtractionUnit(unit),
      files: unit.files.map((file) => ({
        path: file.path,
        size: file.size,
        type: file.type,
        extracted: true,
        text: truncateForModel(file.text),
      })),
    };
    try {
      return await extractStructuredData(archive, orgId, ai, {
        mode: "repository",
        unitLabel: unit.label,
      });
    } catch {
      // A failed group must not abort the rest of the ingestion.
      return {};
    }
  };

  // Bounded concurrency keeps large repositories practical without flooding
  // the provider with simultaneous requests.
  const UNIT_CONCURRENCY = 3;
  for (let index = 0; index < units.length; index += UNIT_CONCURRENCY) {
    const batch = units.slice(index, index + UNIT_CONCURRENCY);
    const results = await Promise.all(batch.map(extractUnit));

    for (let batchIndex = 0; batchIndex < batch.length; batchIndex += 1) {
      const unit = batch[batchIndex];
      const extracted = results[batchIndex];

      if (extracted.summary?.trim()) summaries.push(`[${unit.label}] ${extracted.summary.trim()}`);

      for (const entry of extracted.knowledgeEntries ?? []) {
        const content = entry.content?.trim();
        if (!content) continue;
        const key = `${entry.topic}::${content}`.toLowerCase();
        if (seenKnowledge.has(key)) continue;
        seenKnowledge.add(key);
        knowledgeEntries.push({
          topic: entry.topic,
          content,
          source: entry.source ?? entry.sources?.[0] ?? null,
          sources: entry.sources?.length ? entry.sources : entry.source ? [entry.source] : unit.files.map((f) => f.path),
        });
      }

      for (const fact of extracted.facts ?? []) {
        const text = fact.fact?.trim();
        if (!text) continue;
        const key = text.toLowerCase();
        if (seenFacts.has(key)) continue;
        seenFacts.add(key);
        facts.push({
          fact: text,
          type: fact.type || "context",
          confidence: Math.min(100, Math.max(0, fact.confidence ?? 80)),
          source: fact.source ?? fact.sources?.[0] ?? null,
          sources: fact.sources?.length ? fact.sources : fact.source ? [fact.source] : unit.files.map((f) => f.path),
        });
      }

      for (const item of extracted.suggestedWork ?? []) {
        if (item.title?.trim()) {
          suggestedWork.push({ title: item.title.trim(), reason: item.reason ?? "", source: item.source ?? null });
        }
      }

      for (const item of extracted.modules ?? []) {
        const name = item.name?.trim();
        if (!name || modules.some((row) => row.name.toLowerCase() === name.toLowerCase())) continue;
        modules.push({ name, responsibility: item.responsibility, files: item.files });
      }
    }
  }

  const synthesis = await synthesizeUnderstanding(ai, orgId, {
    summaries,
    modules,
    knowledgeEntries,
    facts,
    files,
  });

  for (const entry of synthesis.knowledgeEntries) {
    const content = entry.content?.trim();
    if (!content) continue;
    const key = `${entry.topic}::${content}`.toLowerCase();
    if (seenKnowledge.has(key)) continue;
    seenKnowledge.add(key);
    knowledgeEntries.push({ topic: entry.topic, content, source: null, sources: files.map((f) => f.path) });
  }
  for (const fact of synthesis.facts) {
    const text = fact.fact?.trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seenFacts.has(key)) continue;
    seenFacts.add(key);
    facts.push({
      fact: text,
      type: fact.type || "context",
      confidence: Math.min(100, Math.max(0, fact.confidence ?? 80)),
      source: null,
      sources: files.map((f) => f.path),
    });
  }

  return {
    overview: synthesis.overview,
    facts: facts.slice(0, 80),
    knowledgeEntries: knowledgeEntries.slice(0, 120),
    suggestedWork: suggestedWork.slice(0, 12),
    modules: modules.slice(0, 20),
    processedFiles: files,
    ignoredPaths,
  };
}

interface SynthesisSignal {
  summaries: string[];
  modules: ExtractionResult["modules"];
  knowledgeEntries: ExtractionResult["knowledgeEntries"];
  facts: ExtractionResult["facts"];
  files: PreparedFile[];
}

function clip(value: string, max: number): string {
  const text = value.trim();
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

async function synthesizeUnderstanding(
  ai: AiExecutor,
  _orgId: string,
  signal: SynthesisSignal,
): Promise<Pick<ExtractionResult, "overview" | "knowledgeEntries" | "facts">> {
  const prompt = [
    "You synthesise ONE project overview from structured extractions of the repository's file groups.",
    "Return JSON only with: overview (what the project does, its domain, tech stack, architecture, main application areas, constraints), knowledgeEntries ([{topic, content}] for cross-cutting architecture/modules/workflows/decisions not already listed), facts ([{fact, type, confidence}] for verified stack/config details).",
    "Rules: use only the evidence below; do not invent functionality, business decisions or architecture; keep knowledge concise and meaningful; never copy raw code.",
    "",
    "GROUP SUMMARIES:",
    signal.summaries.map((summary) => clip(summary, 600)).join("\n") || "(none)",
    "",
    "MODULES:",
    signal.modules
      .slice(0, 20)
      .map((module) => `- ${clip(module.name, 120)}: ${clip(module.responsibility ?? "", 350)} (${(module.files ?? []).slice(0, 10).join(", ")})`)
      .join("\n") || "(none)",
    "",
    "EXTRACTED KNOWLEDGE:",
    signal.knowledgeEntries
      .slice(0, 60)
      .map((entry) => `- ${clip(entry.topic, 60)}: ${clip(entry.content, 500)}`)
      .join("\n") || "(none)",
    "",
    "EXTRACTED FACTS:",
    signal.facts.slice(0, 50).map((fact) => `- ${clip(fact.fact, 250)}`).join("\n") || "(none)",
    "",
    "FILE INVENTORY:",
    signal.files.map((file) => `- ${file.path} (${file.type})`).join("\n") || "(none)",
  ].join("\n");

  try {
    const result = await ai.generateStructured<{
      overview?: string;
      knowledgeEntries?: Array<{ topic: string; content: string }>;
      facts?: Array<{ fact: string; type: string; confidence: number }>;
    }>("PROJECT_IMPORT_SYNTHESIS", prompt.slice(0, 60000));
    return {
      overview: result.data?.overview?.trim() || null,
      knowledgeEntries: result.data?.knowledgeEntries ?? [],
      facts: result.data?.facts ?? [],
    };
  } catch {
    return { overview: null, knowledgeEntries: [], facts: [] };
  }
}
