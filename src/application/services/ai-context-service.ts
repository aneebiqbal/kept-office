import { getDb } from "@/infrastructure/db";
import { importedKnowledge, projectFacts, tasks } from "@/infrastructure/db/schema";
import { eq, and } from "drizzle-orm";

export interface ContextSnippet {
  source: string;
  content: string;
  relevanceScore: number;
  type: "fact" | "knowledge" | "task" | "decision" | "commitment";
}

export class ProjectAIContextService {
  constructor(private orgId: string) {}

  async getRelevantContext(projectId: string, query: string, maxSnippets = 5): Promise<ContextSnippet[]> {
    const db = getDb();
    const queryTerms = query.toLowerCase().split(/\s+/).filter(w => w.length > 3);

    const facts = await db.select().from(projectFacts).where(
      and(
        eq(projectFacts.projectId, projectId),
        eq(projectFacts.orgId, this.orgId),
      ),
    );

    const knowledgeList = await db.select().from(importedKnowledge).where(
      and(
        eq(importedKnowledge.projectId, projectId),
        eq(importedKnowledge.orgId, this.orgId),
      ),
    );

    const taskRows = await db.select().from(tasks).where(
      and(
        eq(tasks.projectId, projectId),
        eq(tasks.orgId, this.orgId),
      ),
    );

    const snippets: ContextSnippet[] = [];

    for (const fact of facts) {
      const score = this.scoreRelevance(fact.fact, queryTerms);
      if (score > 0) {
        snippets.push({
          source: `fact: ${fact.factType}`,
          content: fact.fact,
          relevanceScore: score,
          type: "fact",
        });
      }
    }

    for (const entry of knowledgeList) {
      const score = this.scoreRelevance(`${entry.topic} ${entry.content}`, queryTerms);
      if (score > 0) {
        snippets.push({
          source: `knowledge: ${entry.topic}`,
          content: entry.content,
          relevanceScore: score,
          type: "knowledge",
        });
      }
    }

    for (const task of taskRows) {
      const score = this.scoreRelevance(`${task.title} ${task.context ?? ""}`, queryTerms);
      if (score > 0) {
        snippets.push({
          source: `task: ${task.title}`,
          content: task.context || task.title,
          relevanceScore: score,
          type: "task",
        });
      }
    }

    snippets.sort((a, b) => b.relevanceScore - a.relevanceScore);
    return snippets.slice(0, maxSnippets);
  }

  private scoreRelevance(text: string, queryTerms: string[]): number {
    const lower = text.toLowerCase();
    let score = 0;
    for (const term of queryTerms) {
      if (lower.includes(term)) score += 1;
    }
    return score;
  }

  async getContextSummary(projectId: string): Promise<string> {
    const db = getDb();

    const facts = await db.select().from(projectFacts).where(
      and(eq(projectFacts.projectId, projectId), eq(projectFacts.orgId, this.orgId)),
    );

    const knowledge = await db.select().from(importedKnowledge).where(
      and(eq(importedKnowledge.projectId, projectId), eq(importedKnowledge.orgId, this.orgId)),
    );

    const parts: string[] = [];

    if (facts.length > 0) {
      parts.push("## Project Facts\n" + facts.slice(0, 20).map(f => `- ${f.fact}`).join("\n"));
    }

    if (knowledge.length > 0) {
      parts.push("## Imported Knowledge\n" + knowledge.slice(0, 15).map(k => `### ${k.topic}\n${k.content.substring(0, 500)}`).join("\n\n"));
    }

    return parts.join("\n\n");
  }
}
