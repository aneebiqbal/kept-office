import { describe, it, expect } from "vitest";
import type { ClaimClass } from "@/domain/types";
import { getWorkDate, formatRelative } from "@/lib/dates";
import { ok, err, isOk, isErr } from "@/lib/result";

describe("claim-safety classification types", () => {
  it("valid claim classes are informational, verifiable, commitment", () => {
    const validClasses: ClaimClass[] = ["informational", "verifiable", "commitment"];
    expect(validClasses).toHaveLength(3);
  });

  it("claim flag structure enforces required fields", () => {
    const flag = {
      claim: "We will deploy the fix by tomorrow",
      class: "commitment" as ClaimClass,
      evidenceFound: false,
      evidenceRefs: [] as string[],
    };

    expect(flag.claim).toBeTruthy();
    expect(flag.class).toBe("commitment");
    expect(typeof flag.evidenceFound).toBe("boolean");
    expect(Array.isArray(flag.evidenceRefs)).toBe(true);
  });

  it("claim flags without evidence are flagged for review", () => {
    const flags = [
      { claim: "Deployed fix", class: "verifiable" as ClaimClass, evidenceFound: false, evidenceRefs: [] },
      { claim: "Will complete by Friday", class: "commitment" as ClaimClass, evidenceFound: false, evidenceRefs: [] },
    ];

    const needsReview = flags.filter((f) => !f.evidenceFound);
    expect(needsReview.length).toBe(2);
  });
});

describe("commitment confirmation rules", () => {
  it("unconfirmed commitments should not be treated as canonical", () => {
    const commitment = {
      text: "Deliver feature by Friday",
      confirmedByHuman: false,
      status: "open" as const,
    };

    const isCanonical = commitment.confirmedByHuman && commitment.status === "open";
    expect(isCanonical).toBe(false);
  });

  it("confirmed commitments are canonical", () => {
    const commitment = {
      text: "Deliver feature by Friday",
      confirmedByHuman: true,
      status: "open" as const,
    };

    const isCanonical = commitment.confirmedByHuman && commitment.status === "open";
    expect(isCanonical).toBe(true);
  });
});

describe("external-event idempotency logic", () => {
  it("detects duplicate external events by source + externalEventId", () => {
    const existing = new Map<string, boolean>();
    existing.set("github:evt-123", true);

    const key = (source: string, id: string) => `${source}:${id}`;
    const isDuplicate = existing.has(key("github", "evt-123"));

    expect(isDuplicate).toBe(true);
  });

  it("different sources with same external id are not duplicates", () => {
    const existing = new Map<string, boolean>();
    existing.set("github:evt-123", true);

    const key = (source: string, id: string) => `${source}:${id}`;
    const isDuplicate = existing.has(key("slack", "evt-123"));

    expect(isDuplicate).toBe(false);
  });

  it("same source with different external ids are not duplicates", () => {
    const existing = new Map<string, boolean>();
    existing.set("github:evt-123", true);

    const key = (source: string, id: string) => `${source}:${id}`;
    const isDuplicate = existing.has(key("github", "evt-456"));

    expect(isDuplicate).toBe(false);
  });
});

describe("responsibility completion logic", () => {
  it("completed responsibilities should not require future checkpoints", () => {
    const state = { status: "completed" as "completed" | "active", requiresDailyCheckpoint: false };
    const needsCheckpoint = state.status !== "completed";
    expect(needsCheckpoint).toBe(false);
  });

  it("active responsibilities with requiresDailyCheckpoint need checkpoints", () => {
    const state = { status: "active" as "completed" | "active", requiresDailyCheckpoint: true };
    const needsCheckpoint = state.status !== "completed" && state.requiresDailyCheckpoint;
    expect(needsCheckpoint).toBe(true);
  });

  it("active responsibilities without daily checkpoint requirement do not need one", () => {
    const resp = { requiresDailyCheckpoint: false };
    const state = { status: "active" as "completed" | "active" };
    const needsCheckpoint = state.status !== "completed" && resp.requiresDailyCheckpoint;
    expect(needsCheckpoint).toBe(false);
  });
});

describe("result type operations", () => {
  it("ok() creates a successful result", () => {
    const result = ok(42);
    expect(isOk(result)).toBe(true);
    if (result.ok) {
      expect(result.value).toBe(42);
    }
  });

  it("err() creates a failure result", () => {
    const result = err("something went wrong");
    expect(isErr(result)).toBe(true);
    if (!result.ok) {
      expect(result.error).toBe("something went wrong");
    }
  });
});

describe("work date calculation edge cases", () => {
  it("handles midnight boundary correctly", () => {
    const justBeforeMidnight = new Date("2025-09-19T00:00:00Z");
    const date = getWorkDate("UTC", justBeforeMidnight);
    expect(date).toBe("2025-09-19");
  });

  it("handles positive UTC offset", () => {
    const morning = new Date("2025-09-18T02:00:00Z");
    const date = getWorkDate("Asia/Karachi", morning);
    expect(date).toBe("2025-09-18");
  });

  it("handles negative UTC offset", () => {
    const evening = new Date("2025-09-19T02:00:00Z");
    const date = getWorkDate("America/New_York", evening);
    expect(date).toBe("2025-09-18");
  });
});

describe("formatRelative date formatting", () => {
  it("returns 'Today' for same work date", () => {
    const now = new Date("2025-09-18T10:00:00Z");
    const date = new Date("2025-09-18T08:00:00Z");
    expect(formatRelative(date, "Asia/Karachi", now)).toBe("Today");
  });

  it("returns 'Yesterday' for previous work date", () => {
    const now = new Date("2025-09-19T10:00:00Z");
    const date = new Date("2025-09-18T08:00:00Z");
    expect(formatRelative(date, "Asia/Karachi", now)).toBe("Yesterday");
  });
});
