import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/webhooks/github/route";

function webhookRequest(body: string, signature: string): NextRequest {
  return new NextRequest("http://localhost/api/webhooks/github", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-hub-signature-256": signature,
      "x-github-delivery": "delivery-1",
      "x-github-event": "push",
    },
    body,
  });
}

describe("GitHub webhook authentication", () => {
  const ORIGINAL = process.env.GITHUB_WEBHOOK_SECRET;

  afterEach(() => {
    if (ORIGINAL === undefined) delete process.env.GITHUB_WEBHOOK_SECRET;
    else process.env.GITHUB_WEBHOOK_SECRET = ORIGINAL;
  });

  it("rejects every request when the webhook secret is not configured", async () => {
    delete process.env.GITHUB_WEBHOOK_SECRET;
    const response = await POST(webhookRequest("{}", "sha256=anything"));
    expect(response.status).toBe(503);
  });

  it("rejects an invalid signature", async () => {
    process.env.GITHUB_WEBHOOK_SECRET = "test-secret";
    const response = await POST(webhookRequest("{}", "sha256=deadbeef"));
    expect(response.status).toBe(401);
  });

  it("rejects a missing signature", async () => {
    process.env.GITHUB_WEBHOOK_SECRET = "test-secret";
    const response = await POST(webhookRequest("{}", ""));
    expect(response.status).toBe(401);
  });
});
