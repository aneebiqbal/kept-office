import { describe, expect, it } from "vitest";
import { MockTaskRepository } from "@/infrastructure/repositories/mock/task";
import { SEED_ORG_ID } from "@/mocks/seeds/seed-ids";

describe("task batch repositories", () => {
  it("loads tasks by ids in one batch and matches getById", async () => {
    const repo = new MockTaskRepository();
    const all = await repo.getByOrgId(SEED_ORG_ID);
    const ids = all.slice(0, 3).map((t) => t.id);

    const map = await repo.getByIds(ids);

    expect(map.size).toBe(ids.length);
    for (const id of ids) {
      expect(map.get(id)).toEqual(await repo.getById(id));
    }
  });

  it("omits unknown ids and returns an empty map for no ids", async () => {
    const repo = new MockTaskRepository();
    const all = await repo.getByOrgId(SEED_ORG_ID);
    const known = all[0]?.id ?? "missing";

    const map = await repo.getByIds([known, "00000000-0000-0000-0000-000000000999"]);
    expect(map.has(known)).toBe(true);
    expect(map.has("00000000-0000-0000-0000-000000000999")).toBe(false);
    expect((await repo.getByIds([])).size).toBe(0);
  });
});
