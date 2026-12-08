import { describe, expect, it } from "vitest";
import { MockTaskRepository } from "@/infrastructure/repositories/mock/task";
import { MockBlockerRepository } from "@/infrastructure/repositories/mock/blocker";
import { MockCommitmentRepository } from "@/infrastructure/repositories/mock/commitment";
import { MockEventRepository } from "@/infrastructure/repositories/mock/event";
import { MockClientRepository } from "@/infrastructure/repositories/mock/client";
import {
  SEED_ORG_ID,
  SEED_PROJECT_NUHERBS,
  SEED_PROJECT_RELAY,
  SEED_PROJECT_UVEL,
} from "@/mocks/seeds/seed-ids";

const PROJECT_IDS = [SEED_PROJECT_RELAY, SEED_PROJECT_NUHERBS, SEED_PROJECT_UVEL];

describe("project page batch repositories", () => {
  it("groups tasks by project id", async () => {
    const repo = new MockTaskRepository();
    const map = await repo.getByProjectIds([...PROJECT_IDS, "missing-project"]);

    expect(map.has("missing-project")).toBe(false);
    for (const id of PROJECT_IDS) {
      expect(map.get(id) ?? []).toEqual(await repo.getByProjectId(id));
    }
  });

  it("returns an empty map when no project ids are supplied", async () => {
    const tasks = new MockTaskRepository();
    const events = new MockEventRepository();
    const clients = new MockClientRepository();

    expect((await tasks.getByProjectIds([])).size).toBe(0);
    expect((await events.getByProjectIds([])).size).toBe(0);
    expect((await clients.getByIds([])).size).toBe(0);
  });

  it("returns the latest events per project, honouring the limit", async () => {
    const repo = new MockEventRepository();
    const map = await repo.getByProjectIds(PROJECT_IDS, 1);

    for (const id of PROJECT_IDS) {
      const latest = await repo.getByProject(id, 1);
      expect(map.get(id) ?? []).toEqual(latest);
    }
  });

  it("groups open blockers and commitments by project id", async () => {
    const blockers = new MockBlockerRepository();
    const commitments = new MockCommitmentRepository();

    const blockerMap = await blockers.getOpenByProjectIds(PROJECT_IDS);
    const commitmentMap = await commitments.getOpenByProjectIds(PROJECT_IDS);
    for (const id of PROJECT_IDS) {
      expect(blockerMap.get(id) ?? []).toEqual(await blockers.getOpenByProject(id));
      expect(commitmentMap.get(id) ?? []).toEqual(await commitments.getOpenByProject(id));
    }
  });

  it("loads clients by ids in one batch", async () => {
    const repo = new MockClientRepository();
    const byOrg = await repo.getByOrgId(SEED_ORG_ID);
    if (byOrg.length === 0) return;
    const ids = byOrg.map((c) => c.id);
    const map = await repo.getByIds(ids);

    for (const id of ids) {
      expect(map.get(id)).toEqual(await repo.getById(id));
    }
  });
});
