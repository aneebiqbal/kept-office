import { describe, expect, it } from "vitest";
import { buildInboxItems } from "@/application/inbox-service";
import type { Repositories } from "@/application/services";
import type { ClientMessage } from "@/domain/messages/message";
import type { Blocker } from "@/domain/blockers/blocker";
import type { Commitment } from "@/domain/commitments/commitment";

/**
 * Regression tests for the inbox batching change: the three per-project
 * lookups must become three queries total, without changing the produced
 * items, their order, or visibility rules.
 */

interface ProjectRow {
  id: string;
  name: string;
}

interface MessageRow {
  id: string;
  projectId: string;
  direction: "inbound" | "outbound";
  occurredAt: Date;
  text: string;
}

interface BlockerRow {
  id: string;
  projectId: string;
  description: string;
  openedAt: Date;
}

interface CommitmentRow {
  id: string;
  projectId: string;
  text: string;
  dueAt: Date | null;
}

function makeRepos(
  projects: ProjectRow[],
  messages: MessageRow[] = [],
  blockers: BlockerRow[] = [],
  commitments: CommitmentRow[] = [],
) {
  const calls = { messages: 0, blockers: 0, commitments: 0 };

  const messagesByProject = new Map<string, ClientMessage[]>();
  for (const m of messages) {
    if (!messagesByProject.has(m.projectId)) messagesByProject.set(m.projectId, []);
    messagesByProject.get(m.projectId)!.push(m as ClientMessage);
  }
  const blockersByProject = new Map<string, Blocker[]>();
  for (const b of blockers) {
    if (!blockersByProject.has(b.projectId)) blockersByProject.set(b.projectId, []);
    blockersByProject.get(b.projectId)!.push(b as Blocker);
  }
  const commitmentsByProject = new Map<string, Commitment[]>();
  for (const c of commitments) {
    if (!commitmentsByProject.has(c.projectId)) commitmentsByProject.set(c.projectId, []);
    commitmentsByProject.get(c.projectId)!.push(c as Commitment);
  }

  const repos = {
    projects: { getByOrgId: async () => projects },
    projectAssignments: { getByPerson: async () => [] },
    tasks: { getByAssignee: async () => [] },
    qaTasks: { getByAssignee: async () => [] },
    teams: { getByOrgId: async () => [] },
    teamMembers: { getByTeamId: async () => [] },
    messages: {
      getByProjectIds: async (ids: string[]) => {
        calls.messages++;
        const map = new Map<string, ClientMessage[]>();
        for (const id of ids) map.set(id, messagesByProject.get(id) ?? []);
        return map;
      },
    },
    blockers: {
      getOpenByProjectIds: async (ids: string[]) => {
        calls.blockers++;
        const map = new Map<string, Blocker[]>();
        for (const id of ids) map.set(id, blockersByProject.get(id) ?? []);
        return map;
      },
    },
    commitments: {
      getOpenByProjectIds: async (ids: string[]) => {
        calls.commitments++;
        const map = new Map<string, Commitment[]>();
        for (const id of ids) map.set(id, commitmentsByProject.get(id) ?? []);
        return map;
      },
    },
  } as unknown as Repositories;

  return { repos, calls };
}

const owner = { id: "p1", role: "owner", orgId: "org1" } as const;

describe("buildInboxItems batching", () => {
  it("issues three batch queries for many projects (not three per project)", async () => {
    const projects = Array.from({ length: 5 }, (_, i) => ({ id: `proj-${i}`, name: `Project ${i}` }));
    const { repos, calls } = makeRepos(projects);

    await buildInboxItems(repos, owner, "org1", "UTC");

    expect(calls.messages).toBe(1);
    expect(calls.blockers).toBe(1);
    expect(calls.commitments).toBe(1);
  });

  it("returns no items and issues no batch queries for an empty project list", async () => {
    const { repos, calls } = makeRepos([]);

    const items = await buildInboxItems(repos, owner, "org1", "UTC");

    expect(items).toEqual([]);
    expect(calls.messages).toBe(0);
    expect(calls.blockers).toBe(0);
    expect(calls.commitments).toBe(0);
  });

  it("builds reply/blocker/commitment items across projects and sorts by recency", async () => {
    const projects = [
      { id: "proj-a", name: "Project A" },
      { id: "proj-b", name: "Project B" },
    ];
    const now = Date.now();
    const messages: MessageRow[] = [
      // A: unanswered inbound -> reply needed
      { id: "m1", projectId: "proj-a", direction: "inbound", occurredAt: new Date(now - 1000 * 60 * 60), text: "Question about A" },
      // B: answered inbound -> no item
      { id: "m2", projectId: "proj-b", direction: "inbound", occurredAt: new Date(now - 1000 * 60 * 30), text: "Question about B" },
      { id: "m3", projectId: "proj-b", direction: "outbound", occurredAt: new Date(now - 1000 * 60 * 20), text: "Answer" },
    ];
    const blockers: BlockerRow[] = [
      { id: "b1", projectId: "proj-b", description: "Blocked on API", openedAt: new Date(now - 1000 * 60 * 60 * 24) },
    ];
    const commitments: CommitmentRow[] = [
      { id: "c1", projectId: "proj-a", text: "Due yesterday", dueAt: new Date(now - 1000 * 60 * 60 * 24) },
      // Not overdue -> ignored
      { id: "c2", projectId: "proj-a", text: "Due next week", dueAt: new Date(now + 1000 * 60 * 60 * 24) },
    ];

    const { repos } = makeRepos(projects, messages, blockers, commitments);
    const items = await buildInboxItems(repos, owner, "org1", "UTC");

    expect(items.map((i) => i.id).sort()).toEqual(["blocker-b1", "commitment-c1", "reply-m1"]);
    // Most recent first: reply-m1 (1h ago), blocker-b1 (24h), commitment-c1 (24h).
    expect(items[0].id).toBe("reply-m1");
    expect(items.map((i) => i.project).sort()).toEqual(["Project A", "Project A", "Project B"]);
  });

  it("scopes batching to the visible projects only", async () => {
    const projects = [{ id: "visible", name: "Visible" }];
    const messages: MessageRow[] = [
      { id: "m1", projectId: "visible", direction: "inbound", occurredAt: new Date(), text: "Hi" },
      { id: "m2", projectId: "hidden", direction: "inbound", occurredAt: new Date(), text: "Secret" },
    ];
    const { repos } = makeRepos(projects, messages);
    const items = await buildInboxItems(repos, owner, "org1", "UTC");

    expect(items).toHaveLength(1);
    expect(items[0].id).toBe("reply-m1");
  });
});
