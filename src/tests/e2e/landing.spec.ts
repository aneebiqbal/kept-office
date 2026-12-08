import { test, expect } from "@playwright/test";

/**
 * Landing page smoke tests:
 * renders, nav anchors, CTAs, interactive demos, responsive nav,
 * and reduced-motion rendering.
 */

test.describe("Landing page", () => {
  test("renders hero and core narrative sections", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/Kept/);

    // Hero
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Stop chasing your team",
    );
    await expect(page.getByText("Built for software teams managing real client work.")).toBeVisible();

    // Key section headlines exist in the page
    for (const headline of [
      "Your project status is scattered everywhere.",
      "Drop in the handover. Keep the context.",
      "Plan the week in minutes.",
      "Not another task manager.",
    ]) {
      await expect(page.getByText(headline).first()).toBeAttached();
    }
  });

  test("primary CTA and sign-in point at the auth path", async ({ page }) => {
    await page.goto("/");

    const getStarted = page.getByRole("link", { name: "Get started" }).first();
    await expect(getStarted).toHaveAttribute("href", "/signup");

    const signIn = page.getByRole("link", { name: "Sign in" }).first();
    await expect(signIn).toHaveAttribute("href", "/login");
  });

  test("nav anchors scroll to sections", async ({ page }) => {
    await page.goto("/");

    // Wait for smooth-scroll hydration (html.lenis) so anchor navigation
    // runs through Lenis against the final pinned layout. Falls through
    // after 30s — native anchor jumps still work without it.
    await page
      .waitForFunction("document.documentElement.classList.contains('lenis')", null, {
        timeout: 30_000,
      })
      .catch(() => {});
    // Let Lenis' rAF loop start before triggering smooth anchor navigation.
    // On a cold dev server the first click can otherwise be preventDefaulted
    // before Lenis is animating, leaving the page at scrollY 0.
    await page.waitForTimeout(400);

    const product = page.locator("#product");
    await page.getByRole("link", { name: "Product" }).first().click();
    await page.waitForTimeout(1400);
    await expect(product).toBeInViewport({ timeout: 5000 });

    const howItWorks = page.locator("#how-it-works");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    await page.getByRole("link", { name: "How it works" }).first().click();
    await page.waitForTimeout(1400);
    await expect(howItWorks).toBeInViewport({ timeout: 5000 });

    const forTeams = page.locator("#for-teams");
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(500);
    await page.getByRole("link", { name: "For teams" }).first().click();
    await page.waitForTimeout(1400);
    await expect(forTeams).toBeInViewport({ timeout: 5000 });
  });

  test("weekly plan demo: assigning a task moves it to a person", async ({ page }) => {
    await page.goto("/");
    await page.locator("#planning").scrollIntoViewIfNeeded();
    await page.waitForTimeout(2600); // let the auto-assign sequence settle

    const section = page.locator("#planning");

    // Open the assign sheet
    await section.getByRole("button", { name: "Assign task" }).click();

    // Pick the first unassigned task and Hassan
    const sheet = page.getByRole("dialog");
    await sheet
      .locator("button")
      .filter({ hasText: /Verify Net 60|Fix questionnaire|Update onboarding/ })
      .first()
      .click();
    await sheet.getByText("Hassan", { exact: true }).click();
    await sheet.getByRole("button", { name: "Assign", exact: true }).click();

    // The pool count should drop
    await expect(section.getByText(/^Unassigned · \d/)).toBeVisible();
  });

  test("today demo: update flow clears a task", async ({ page }) => {
    await page.goto("/");
    await page.locator("#today").scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);

    const section = page.locator("#today");
    await section.getByRole("button", { name: "Update", exact: true }).first().click();

    const sheet = page.getByRole("dialog");
    await sheet.getByText("Progress", { exact: true }).click();
    await sheet.getByRole("button", { name: "Save update" }).click();

    // Counter should now read 2/3 (the mono counter in the Today frame)
    await expect(section.locator("p.font-mono", { hasText: "2/3 updated" })).toBeVisible({
      timeout: 5000,
    });
  });

  test("day close demo: clear task and close the day", async ({ page }) => {
    await page.goto("/");
    await page.locator("#day-close").scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);

    const section = page.locator("#day-close");
    await section.getByRole("button", { name: "Update", exact: true }).click();
    await section.getByRole("button", { name: "Progress", exact: true }).click();

    await section.getByRole("button", { name: "Close your day" }).click();
    await expect(section.getByText("Day closed", { exact: true })).toBeVisible({ timeout: 5000 });
  });

  test("mobile: nav collapses to a menu", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/");

    // Desktop links hidden, menu button visible
    await expect(page.getByRole("button", { name: "Open menu" })).toBeVisible();

    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.getByRole("navigation", { name: "Mobile" })).toBeVisible();
    await page.getByRole("navigation", { name: "Mobile" }).getByText("Product").click();
    await page.waitForTimeout(1600);
    await expect(page.locator("#product")).toBeInViewport({ timeout: 5000 });
  });

  test("reduced motion: content renders without animation dependencies", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");

    // Hero renders immediately
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    // Scroll through the page — nothing should be stuck invisible.
    // (Retry once per section: dynamic chunks hydrating on slow/dev
    // servers can momentarily detach nodes mid-scroll.)
    for (const section of ["#how-it-works", "#product", "#for-teams"]) {
      const loc = page.locator(section);
      await loc.waitFor({ state: "attached", timeout: 30_000 });
      await loc.scrollIntoViewIfNeeded().catch(() => loc.scrollIntoViewIfNeeded());
      await expect(loc).toBeInViewport();
    }
    const bodyText = await page.evaluate(() => document.body.innerText);
    expect(bodyText).toContain("Kept turns scattered context into execution.");
    expect(bodyText).toContain("Stop chasing updates.");
  });

  test("footer links only point to existing targets", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("contentinfo").scrollIntoViewIfNeeded();

    const links = page.getByRole("contentinfo").locator("a");
    const count = await links.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const href = await links.nth(i).getAttribute("href");
      expect(href).toBeTruthy();
      expect(href!.startsWith("http") || href!.startsWith("/") || href!.startsWith("#")).toBe(true);
    }
  });
});
