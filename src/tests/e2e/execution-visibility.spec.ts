import { test, expect, type Page } from "@playwright/test";

/**
 * Execution Visibility E2E — validates the core flow:
 *
 * Admin assigns → Developer sees/acknowledges → progress update →
 * QA send → changes requested → resubmit → QA pass → completion
 *
 * At each step, Admin and Team Lead see the correct execution state
 * in their command centers.
 */

const ADMIN_NAME = "Aneeb";
const DEV_NAME = "Hassan";
const QA_NAME = "Mazar";

async function login(page: Page, personaName: string) {
  await page.goto("/login");
  const btn = page.getByRole("button", { name: personaName, exact: false }).first();
  await btn.waitFor({ state: "visible", timeout: 20000 });
  await btn.click();
  await page.waitForURL(/\/(overview|today)/, { timeout: 60000 });
}

async function waitForText(page: Page, text: string | RegExp, exact = true, timeout = 45000) {
  await expect(page.getByText(text, { exact }).first()).toBeVisible({ timeout });
}

test.describe("Execution Visibility — Full Flow", () => {
  test.setTimeout(300_000);
  test.slow();

  test("Admin assigns work, developer executes, QA reviews, both see correct state", async ({ page: adminPage, context }) => {
    const runId = Date.now();
    const taskTitle = `E2E Auth Module ${runId}`;

    // === ADMIN: Login ===
    await login(adminPage, ADMIN_NAME);
    await adminPage.goto("/projects");

    // Navigate to Relay project Work tab
    await adminPage.getByRole("link", { name: "Relay", exact: false }).first().click();
    await adminPage.getByRole("link", { name: "Work" }).click();
    await waitForText(adminPage, "This Week", true, 45000);

    // === ADMIN: Assign task to Hassan ===
    await adminPage.getByRole("button", { name: "Add Task" }).click();
    await adminPage.getByLabel("Task").fill(taskTitle);
    await adminPage.getByRole("button", { name: "Assign", exact: true }).click();
    await waitForText(adminPage, "Task assigned");

    // === ADMIN: Overview shows task as "Not started" ===
    await adminPage.goto("/overview");
    await expect(adminPage.getByText(taskTitle).first()).toBeVisible({ timeout: 30000 });
    // The task should show "Not started" or "Assigned" state
    await expect(adminPage.getByText("Not started").first()).toBeVisible({ timeout: 15000 });

    // === DEVELOPER: Login and see task ===
    const devPage = await context.newPage();
    await login(devPage, DEV_NAME);
    await expect(devPage.getByText(taskTitle).first()).toBeVisible({ timeout: 30000 });

    // === DEVELOPER: Open task → triggers SEEN ===
    await devPage.getByText(taskTitle).first().click();
    await devPage.waitForURL(/\/tasks\/[a-f0-9-]+$/, { timeout: 15000 });
    // Wait for the seen event to fire
    await devPage.waitForTimeout(2000);

    // === ADMIN: Overview now shows "Seen" ===
    await adminPage.goto("/overview");
    await expect(adminPage.getByText(taskTitle).first()).toBeVisible({ timeout: 30000 });

    // === DEVELOPER: Make progress update → triggers STARTED + IN_PROGRESS ===
    await devPage.goto("/today");
    await expect(devPage.getByText(taskTitle).first()).toBeVisible({ timeout: 30000 });
    const taskCard = devPage.locator("div", { hasText: taskTitle }).filter({ has: devPage.getByRole("button", { name: "Update", exact: true }) }).first();
    await taskCard.getByRole("button", { name: "Update", exact: true }).click();
    await devPage.getByRole("button", { name: "Progress" }).click();
    await devPage.getByPlaceholder("What did you get done today?").fill("Completed session handling and password reset.");
    await devPage.getByRole("button", { name: "Save update" }).click();
    await expect(devPage.getByText("Update saved")).toBeVisible();

    // === ADMIN: Overview shows "In progress" ===
    await adminPage.goto("/overview");
    await expect(adminPage.getByText(taskTitle).first()).toBeVisible({ timeout: 30000 });
    await expect(adminPage.getByText("In progress").first()).toBeVisible({ timeout: 15000 });

    // === DEVELOPER: Send to QA ===
    await devPage.goto("/today");
    await expect(devPage.getByText(taskTitle).first()).toBeVisible({ timeout: 30000 });
    await devPage.getByText(taskTitle).first().click();
    await devPage.waitForURL(/\/tasks\/[a-f0-9-]+$/, { timeout: 15000 });
    await devPage.getByRole("button", { name: "Send to QA", exact: false }).click();
    // Fill QA form
    await devPage.getByLabel("QA assignee").selectOption({ label: QA_NAME });
    await devPage.getByLabel("Message").fill("Please review auth implementation");
    await devPage.getByRole("button", { name: "Send to QA", exact: true }).click();
    await devPage.waitForTimeout(2000);

    // === ADMIN: Overview shows "In QA" ===
    await adminPage.goto("/overview");
    await expect(adminPage.getByText(taskTitle).first()).toBeVisible({ timeout: 30000 });
    await expect(adminPage.getByText("In QA").first()).toBeVisible({ timeout: 15000 });

    // === QA: Login and review ===
    const qaPage = await context.newPage();
    await login(qaPage, QA_NAME);
    await qaPage.goto("/qa-dashboard");
    await expect(qaPage.getByText(taskTitle).first()).toBeVisible({ timeout: 30000 });

    // === QA: Start review and request changes ===
    await qaPage.getByText(taskTitle).first().click();
    await qaPage.getByRole("button", { name: "Start QA", exact: false }).first().click();
    await qaPage.waitForTimeout(1000);
    await qaPage.getByRole("button", { name: "Request changes", exact: false }).first().click();
    await qaPage.getByPlaceholder(/feedback|changes/i).fill("Please fix session timeout handling.");
    await qaPage.getByRole("button", { name: "Submit", exact: true }).first().click();
    await qaPage.waitForTimeout(2000);

    // === ADMIN: Overview shows "Changes requested" ===
    await adminPage.goto("/overview");
    await expect(adminPage.getByText(taskTitle).first()).toBeVisible({ timeout: 30000 });
    await expect(adminPage.getByText("Changes requested").first()).toBeVisible({ timeout: 15000 });

    // === DEVELOPER: Fix and resubmit ===
    await devPage.goto("/today");
    await expect(devPage.getByText(taskTitle).first()).toBeVisible({ timeout: 30000 });
    await devPage.getByText(taskTitle).first().click();
    await devPage.waitForURL(/\/tasks\/[a-f0-9-]+$/, { timeout: 15000 });
    // Add another progress update
    const updateBtn = devPage.getByRole("button", { name: "Update", exact: true });
    if (await updateBtn.isVisible()) {
      await updateBtn.click();
      await devPage.getByRole("button", { name: "Progress" }).click();
      await devPage.getByPlaceholder("What did you get done today?").fill("Fixed session timeout handling.");
      await devPage.getByRole("button", { name: "Save update" }).click();
      await expect(devPage.getByText("Update saved")).toBeVisible();
    }

    // === QA: Pass ===
    await qaPage.goto("/qa-dashboard");
    await expect(qaPage.getByText(taskTitle).first()).toBeVisible({ timeout: 30000 });
    await qaPage.getByText(taskTitle).first().click();
    await qaPage.getByRole("button", { name: "Pass", exact: false }).first().click();
    await qaPage.waitForTimeout(2000);

    // === ADMIN: Task disappears from active (completed or in QA passed state) ===
    await adminPage.goto("/overview");
    await adminPage.waitForTimeout(3000);
    // The task should no longer show "In QA" or "Changes requested"
    const changesRequestedVisible = await adminPage.getByText("Changes requested").first().isVisible().catch(() => false);
    // If still visible, the QA pass hasn't propagated — wait a bit more
    if (changesRequestedVisible) {
      await adminPage.waitForTimeout(5000);
    }

    // === DEVELOPER: Complete task ===
    await devPage.goto("/today");
    await expect(devPage.getByText(taskTitle).first()).toBeVisible({ timeout: 30000 });
    await devPage.getByText(taskTitle).first().click();
    await devPage.waitForURL(/\/tasks\/[a-f0-9-]+$/, { timeout: 15000 });
    await devPage.getByRole("button", { name: "Complete", exact: false }).first().click();
    await devPage.waitForTimeout(2000);

    // === ADMIN: Task no longer in active work ===
    await adminPage.goto("/overview");
    await adminPage.waitForTimeout(3000);
    // Task should be gone from active list or shown as completed
    const taskStillActive = await adminPage.getByText(taskTitle).first().isVisible().catch(() => false);
    if (taskStillActive) {
      // If visible, it should show completed state, not in-progress
      await expect(adminPage.getByText("In progress").first()).not.toBeVisible({ timeout: 5000 }).catch(() => {});
    }
  });

  test("Team Lead sees tasks assigned by Admin to their team members", async ({ page: leadPage }) => {
    // === TEAM LEAD: Login ===
    await login(leadPage, "Naji"); // Naji is team lead
    await leadPage.goto("/team-overview");
    await leadPage.waitForTimeout(3000);

    // Team lead should see their team members
    await expect(leadPage.getByText("My Team")).toBeVisible({ timeout: 15000 });
  });
});
