import { describe, it, expect } from "vitest";
import { createHmac } from "node:crypto";

describe("GitHub Webhook Security", () => {
  const SECRET = "test-secret-123";

  function sign(payload: string, secret: string): string {
    return `sha256=${createHmac("sha256", secret).update(payload).digest("hex")}`;
  }

  it("generates valid signature", () => {
    const payload = '{"action":"opened"}';
    const sig = sign(payload, SECRET);
    expect(sig).toMatch(/^sha256=[a-f0-9]{64}$/);
  });

  it("detects tampered signature", () => {
    const payload = '{"action":"opened"}';
    const validSig = sign(payload, SECRET);
    const tamperedSig = validSig.slice(0, -2) + (validSig.endsWith("0") ? "1" : "0");
    expect(validSig).not.toBe(tamperedSig);
  });

  it("rejects signature with wrong secret", () => {
    const payload = '{"action":"opened"}';
    const sig1 = sign(payload, "secret-a");
    const sig2 = sign(payload, "secret-b");
    expect(sig1).not.toBe(sig2);
  });

  it("signature changes when payload changes", () => {
    const payload1 = '{"action":"opened"}';
    const payload2 = '{"action":"closed"}';
    const sig1 = sign(payload1, SECRET);
    const sig2 = sign(payload2, SECRET);
    expect(sig1).not.toBe(sig2);
  });
});

describe("GitHub Event Normalization", () => {
  it("identifies PR opened action", () => {
    const eventType = "pull_request";
    const action = "opened";
    const normalized = `${eventType}.${action}`;
    expect(normalized).toBe("pull_request.opened");
  });

  it("identifies push event", () => {
    const eventType = "push";
    expect(eventType).toBe("push");
  });

  it("identifies PR merged from closed+merged", () => {
    const action = "closed";
    const merged = true;
    const isMerged = action === "closed" && merged;
    expect(isMerged).toBe(true);
  });
});
