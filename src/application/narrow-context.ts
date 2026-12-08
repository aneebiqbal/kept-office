import type { Repositories } from "@/application/services";

export interface NarrowContext {
  facts: string[];
  activeTasks: string[];
  commitments: string[];
  recentActivity: string[];
  knowledge: string[];
  recentMessages: string[];
}

export async function retrieveNarrowContext(
  repositories: Repositories,
  projectId: string,
  currentMessage: string,
): Promise<NarrowContext> {
  const allFacts = await repositories.projects.getFacts(projectId);
  const allTasks = await repositories.tasks.getByProjectId(projectId);
  const allCommitments = await repositories.commitments.getOpenByProject(projectId);
  const allActivity = await repositories.events.getByProject(projectId, 8);
  const allKnowledge = await repositories.knowledge.getByProject(projectId);
  const allMessages = await repositories.messages.getRecentByProject(projectId, 8);

  const messageWords = currentMessage.toLowerCase().split(/\s+/).filter((w) => w.length > 3);

  const scoreRelevance = (text: string): number => {
    const lower = text.toLowerCase();
    let score = 0;
    for (const word of messageWords) {
      if (lower.includes(word)) score += 2;
    }
    for (const word of messageWords) {
      if (lower.includes(word.substring(0, 4))) score += 1;
    }
    return score;
  };

  const relevantFacts = allFacts
    .map((f) => ({ text: f.fact, score: scoreRelevance(f.fact) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12)
    .map((f) => f.text);

  const activeTasks: string[] = [];
  for (const task of allTasks) {
    const state = await repositories.tasks.getState(task.id);
    const status = state?.status ?? "active";
    if (status === "active" || status === "blocked") {
      activeTasks.push(task.title);
    }
  }
  const relevantTasks = activeTasks
    .map((t) => ({ text: t, score: scoreRelevance(t) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((t) => t.text);

  const relevantCommitments = allCommitments
    .map((c) => ({ text: c.text, score: scoreRelevance(c.text) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((c) => c.text);

  const relevantActivity = allActivity
    .map((e) => ({ text: `${e.eventType} ${JSON.stringify(e.payload)}`, score: scoreRelevance(`${e.eventType} ${JSON.stringify(e.payload)}`) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((e) => e.text);

  const relevantKnowledge = allKnowledge
    .map((k) => ({ topic: k.topic, content: k.content, text: `${k.topic} ${k.content}`, score: scoreRelevance(`${k.topic} ${k.content}`) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 6)
    .map((k) => `${k.topic}: ${k.content}`);

  const relevantMessages = allMessages
    .map((m) => ({ direction: m.direction, text: m.text, score: scoreRelevance(m.text) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((m) => `${m.direction === "inbound" ? "Client" : "Us"}: ${m.text}`);

  return {
    facts: relevantFacts,
    activeTasks: relevantTasks,
    commitments: relevantCommitments,
    recentActivity: relevantActivity,
    knowledge: relevantKnowledge,
    recentMessages: relevantMessages,
  };
}
