import { normalizeKnowledgeTopic } from "@/domain/knowledge/knowledge";

/**
 * Deterministic duplicate handling for imported knowledge.
 *
 * Matching is exact and normalised (case/whitespace-insensitive). It never
 * overwrites existing rows and never uses semantic similarity or embeddings.
 * The same normalisers are used for facts and for knowledge content so the
 * behaviour is predictable and easy to test.
 */

/** Collapse whitespace and lowercase so trivial formatting differences match. */
export function normalizeKnowledgeText(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

/** Identity key for a fact. */
export function factKey(fact: string): string {
  return normalizeKnowledgeText(fact);
}

/** Identity key for a knowledge entry: canonical topic + normalised content. */
export function knowledgeKey(topic: string, content: string): string {
  return `${normalizeKnowledgeTopic(topic)}::${normalizeKnowledgeText(content)}`;
}

interface DedupeResult<T> {
  kept: T[];
  skipped: T[];
}

/**
 * Drop candidates that are empty, duplicated within the candidate list, or
 * already present in the project. Existing rows are never modified.
 */
export function dedupeFacts<T extends { fact: string }>(
  candidates: T[],
  existing: Array<{ fact: string }>,
): DedupeResult<T> {
  const seen = new Set(existing.map((row) => factKey(row.fact)));
  const kept: T[] = [];
  const skipped: T[] = [];

  for (const candidate of candidates) {
    const key = factKey(candidate.fact);
    if (!key || seen.has(key)) {
      skipped.push(candidate);
      continue;
    }
    seen.add(key);
    kept.push(candidate);
  }

  return { kept, skipped };
}

/**
 * Drop candidates that are empty, duplicated within the candidate list, or
 * already present in the project (same canonical topic and content).
 */
export function dedupeKnowledge<T extends { topic: string; content: string }>(
  candidates: T[],
  existing: Array<{ topic: string; content: string }>,
): DedupeResult<T> {
  const seen = new Set(existing.map((row) => knowledgeKey(row.topic, row.content)));
  const kept: T[] = [];
  const skipped: T[] = [];

  for (const candidate of candidates) {
    const key = knowledgeKey(candidate.topic, candidate.content);
    if (!normalizeKnowledgeText(candidate.content) || seen.has(key)) {
      skipped.push(candidate);
      continue;
    }
    seen.add(key);
    kept.push(candidate);
  }

  return { kept, skipped };
}
