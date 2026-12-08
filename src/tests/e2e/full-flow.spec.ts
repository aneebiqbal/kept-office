import { test, expect, type Page } from "@playwright/test";

/**
 * Kept E2E — the MVP success flow:
 * Upload ZIP → 0 tasks created → assign project → weekly tasks →
 * developer Today → daily updates → client message → AI reply + suggestion →
 * attach to existing task → close day → admin sees cleared team.
 */

const ADMIN_NAME = "Aneeb"; // admin persona
const DEV_NAME = "Hassan"; // developer persona

async function login(page: Page, personaName: string) {
  await page.goto("/login");
  const btn = page.getByRole("button", { name: personaName, exact: false }).first();
  await btn.waitFor({ state: "visible", timeout: 20000 });
  await btn.click();
  // Mock sign-in resolves the person/org against the remote database before
  // redirecting — allow generous headroom for cold connections.
  await page.waitForURL(/\/(overview|today)/, { timeout: 60000 });
}

function crc32(buf: Buffer): number {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

/** Minimal ZIP with one stored (uncompressed) markdown entry. */
function buildZip(fileName: string, content: string): Buffer {
  const nameBuf = Buffer.from(fileName, "utf8");
  const dataBuf = Buffer.from(content, "utf8");
  const crc = crc32(dataBuf);

  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0, 6);
  local.writeUInt16LE(0, 8); // stored
  local.writeUInt16LE(0, 10);
  local.writeUInt16LE(0x2100, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(dataBuf.length, 18);
  local.writeUInt32LE(dataBuf.length, 22);
  local.writeUInt16LE(nameBuf.length, 26);
  local.writeUInt16LE(0, 28);

  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4);
  central.writeUInt16LE(20, 6);
  central.writeUInt16LE(0, 8);
  central.writeUInt16LE(0, 10);
  central.writeUInt16LE(0, 12);
  central.writeUInt16LE(0x2100, 14);
  central.writeUInt32LE(crc, 16);
  central.writeUInt32LE(dataBuf.length, 20);
  central.writeUInt32LE(dataBuf.length, 24);
  central.writeUInt16LE(nameBuf.length, 28);
  central.writeUInt16LE(0, 30);
  central.writeUInt16LE(0, 32);
  central.writeUInt16LE(0, 34);
  central.writeUInt16LE(0, 36);
  central.writeUInt32LE(0, 38);
  central.writeUInt32LE(0, 42);

  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(1, 8);
  eocd.writeUInt16LE(1, 10);
  eocd.writeUInt32LE(central.length + nameBuf.length + dataBuf.length + local.length + nameBuf.length, 12);
  eocd.writeUInt32LE(local.length + nameBuf.length + dataBuf.length, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([local, nameBuf, dataBuf, central, nameBuf, eocd]);
}

test.describe("Kept E2E — Import creates knowledge, humans create work", () => {
  // These flows exercise real imports and RSC streaming against the remote
  // database; individual waits carry their own (still-strict) timeouts, so
  // the test budget must exceed them or valid runs fail on latency alone.
  test.setTimeout(240_000);
  test.slow();

  test("full flow: upload, zero tasks, assign, plan, execute, reply, close day", async ({ page: adminPage, context }) => {
    const runId = Date.now();
    const projectName = `E2E Mythos ${runId}`;

    async function waitForText(page: Page, text: string | RegExp, exact = true, timeout = 45000) {
  // `.first()` — confirmation text can legitimately appear both inline and
  // in a toast; we only need it visible somewhere.
  await expect(page.getByText(text, { exact }).first()).toBeVisible({ timeout });
}

// === ADMIN: login ===
    await login(adminPage, ADMIN_NAME);
    // Go to imports first (fast page) — avoid the heavy /overview render right after login
    await adminPage.goto("/imports");

    // === ADMIN: Upload ZIP ===
    await adminPage.goto("/imports");
    const zipContent = [
      "# Mythos Handover",
      "",
      "## Overview",
      "Mythos is a client portal with authentication and a questionnaire.",
      "",
      "## Pending",
      "- Finish authentication",
      "- Complete 30-question form",
      "- Deploy staging",
      "",
      "## Architecture",
      "Next.js frontend with FastAPI backend and Postgres.",
    ].join("\n");
    const zip = buildZip("handover.md", zipContent);
    await adminPage.setInputFiles('input[name="file"]', {
      name: `mythos-handover-${runId}.zip`,
      mimeType: "application/zip",
      buffer: zip,
    });
    await adminPage.getByRole("button", { name: "Upload and process" }).click();
    await adminPage.waitForURL(/\/imports\/[a-f0-9-]+$/, { timeout: 120000 });
    // Import extraction + RSC streaming over remote DB can be slow; wait for page to settle
    await adminPage.waitForTimeout(5000);

    // === ADMIN: Review — work mentioned is a suggestion, nothing more ===
    await waitForText(adminPage, "Imports create knowledge, not work", true, 90000);
    await waitForText(adminPage, /Work mentioned in handover/i);
    await waitForText(adminPage, "Pending work mentioned", false);

    // === ADMIN: Create project ===
    await adminPage.getByRole("textbox", { name: "Project name" }).first().fill(projectName);
    await adminPage.getByRole("button", { name: "Approve and create project" }).click();
    await adminPage.waitForURL(/\/projects\/[a-f0-9-]+$/, { timeout: 30000 });
    const projectUrl = adminPage.url();

    // === Assert: 0 tasks created ===
    await waitForText(adminPage, "No active work assigned.", true, 60000);

    // === ADMIN: Assign project to Hassan ===
    await adminPage.getByRole("button", { name: "Assign Project" }).first().click();
    const ownerLabel = adminPage.getByText("Primary Owner", { exact: true }).first();
    await expect(ownerLabel).toBeVisible({ timeout: 15000 });
    await adminPage.getByLabel("Primary Owner").first().selectOption({ label: "Hassan" });
    await adminPage.getByRole("button", { name: "Save", exact: true }).first().click();
    await waitForText(adminPage, "Project team saved");

    // === ADMIN: Create weekly tasks (Work tab) ===
    await adminPage.getByRole("link", { name: "Work" }).click();
    await waitForText(adminPage, "This Week", true, 45000);
    for (const title of ["Complete authentication module", "Finish 30-question workflow"]) {
      await adminPage.getByRole("button", { name: "Add Task" }).click();
      await adminPage.getByLabel("Task").fill(title);
      await adminPage.getByRole("button", { name: "Assign", exact: true }).click();
      await waitForText(adminPage, "Task assigned");
    }

    // === DEVELOPER: Today shows exact work ===
    const devPage = await context.newPage();
    await login(devPage, DEV_NAME);
    await expect(devPage.getByText("Today's Focus")).toBeVisible();
    await expect(devPage.getByText("Complete authentication module").first()).toBeVisible();
    await expect(devPage.getByText("Finish 30-question workflow").first()).toBeVisible();

    // === DEVELOPER: Update authentication → Progress ===
    const authCard = devPage.locator("div", { hasText: "Complete authentication module" }).filter({ hasText: "Update" }).first();
    await authCard.getByRole("button", { name: "Update", exact: true }).click();
    await devPage.getByRole("button", { name: "Progress" }).click();
    await devPage.getByPlaceholder("What did you get done today?").fill("Completed email/password auth and started session handling.");
    await devPage.getByRole("button", { name: "Save update" }).click();
    await expect(devPage.getByText("Update saved")).toBeVisible();

    // === DEVELOPER: Client message ===
    await devPage.goto(projectUrl);
    await devPage.getByRole("link", { name: "Client" }).click();
    await devPage.getByLabel("Message").fill("Login still loops after OTP.");
    await devPage.getByRole("button", { name: "Save message" }).click();
    await expect(devPage.getByText("Message saved")).toBeVisible();

    // === AI: contextual reply + task suggestion ===
    await devPage.getByRole("button", { name: "Draft reply" }).click();
    await devPage.getByRole("button", { name: "Generate reply" }).click();
    await expect(devPage.getByRole("button", { name: "Record as sent" })).toBeEnabled({ timeout: 60000 });

    // The old separate task-suggestion AI call was removed; reply generation is
    // the single AI request and potential tasks come from that response.
    await expect(devPage.getByText("Potential tasks")).toBeVisible();
    await expect(devPage.getByText("Fix OTP login loop")).toBeVisible();

    // === DEVELOPER: Update second task ===
    await devPage.goto("/today");
    const secondCard = devPage.locator("div", { hasText: "Finish 30-question workflow" }).filter({ hasText: "Update" }).first();
    await secondCard.getByRole("button", { name: "Update", exact: true }).click();
    await devPage.getByRole("button", { name: "Progress" }).click();
    await devPage.getByPlaceholder("What did you get done today?").fill("Built question rendering and progress persistence.");
    await devPage.getByRole("button", { name: "Save update" }).click();
    await expect(devPage.getByText("Update saved")).toBeVisible();

    // === DEVELOPER: Close Day ===
    await devPage.getByRole("button", { name: "Close Day" }).click();
    await expect(devPage.getByText("Day closed")).toBeVisible();

    // === ADMIN: Overview — Hassan cleared, weekly progress visible ===
    await adminPage.goto("/overview");
    await expect(adminPage.getByText("Hassan").first()).toBeVisible({ timeout: 40000 });
    // Hassan's card shows he's all updated (both tasks done today)
    const hassanCard = adminPage.locator("div", { hasText: "Hassan" }).filter({ hasText: "This week" }).first();
    await expect(hassanCard.getByText(/All updated|Nothing due/)).toBeVisible({ timeout: 15000 });
  });

  test("developer cannot assign work or see admin-only pages", async ({ page }) => {
    await login(page, DEV_NAME);

    // Developer nav has Today/This Week/Inbox/Projects — no Weekly Plan or People
    await expect(page.getByRole("link", { name: "Weekly Plan" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "People" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "This Week" })).toBeVisible();

    // Developer cannot create tasks via API
    const res = await page.evaluate(() =>
      fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: "x", assignedTo: "y", title: "hack" }),
      }).then((r) => r.status),
    );
    expect(res).toBe(403);
  });
});
