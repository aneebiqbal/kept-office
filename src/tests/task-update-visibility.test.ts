import { describe, expect, it } from "vitest";
import { canShowTaskUpdateAction } from "@/lib/task-update-visibility";

describe("canShowTaskUpdateAction", () => {
  it.each(["active", "blocked", "planned"])("shows the update action for %s tasks", (status) => {
    expect(canShowTaskUpdateAction(status, false)).toBe(true);
  });

  it("shows an edit action for a completed task with an editable update from today", () => {
    expect(canShowTaskUpdateAction("completed", true)).toBe(true);
  });

  it("does not offer a new or read-only update action for completed tasks", () => {
    expect(canShowTaskUpdateAction("completed", false)).toBe(false);
  });

  it("does not offer an update action for cancelled tasks", () => {
    expect(canShowTaskUpdateAction("cancelled", true)).toBe(false);
  });
});
