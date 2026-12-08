import { test, expect, type Page } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

/**
 * App shell role check.
 *
 * For each sign-in persona, verifies the sidebar shows exactly the items that
 * role may see, that every visible nav item loads (or 404s where the page
 * guards a role), and that the command palette opens. Captures screenshots at
 * phone / tablet / desktop widths plus a light-mode desktop variant.
 *
 * Runs against a real Postgres DB seeded with `npm run db:seed:demo` and
 * `AUTH_PROVIDER=mock`. Extend this spec for each Phase 4 batch.
 */

const SCREENSHOTS_DIR = path.join(process.cwd(), "docs", "design", "screenshots", "phase3");

const PERSONAS = [
  {
    id: "a0000000-0000-0000-0000-000000000011",
    name: "Aneeb",
    role: "owner",
    slug: "aneeb-owner",
    // Lead + manager: sees Team, My work, Delivery and Settings.
    expected: ["Overview", "My Team", "Weekly Plan", "People", "Today", "Inbox", "Projects", "QA", "Settings"],
    forbidden: ["This Week"],
  },
  {
    id: "a0000000-0000-0000-0000-000000000012",
    name: "NajiUllah",
    role: "team_lead",
    slug: "najiullah-team_lead",
    expected: ["Overview", "My Team", "Weekly Plan", "People", "Today", "This Week", "Inbox", "Projects", "QA"],
    forbidden: ["Settings"],
  },
  {
    id: "a0000000-0000-0000-0000-000000000013",
    name: "Hassan",
    role: "developer",
    slug: "hassan-developer",
    expected: ["Today", "This Week", "Inbox", "Projects"],
    forbidden: ["Overview", "My Team", "Weekly Plan", "People", "QA", "Settings"],
  },
  {
    id: "a0000000-0000-0000-0000-000000000015",
    name: "Mazar Khan",
    role: "qa",
    slug: "mazar-qa",
    expected: ["Today", "This Week", "Inbox", "Projects", "QA"],
    forbidden: ["Overview", "My Team", "Weekly Plan", "People", "Settings"],
  },
] as const;

const NAV_HREF: Record<string, string> = {
  Overview: "/overview",
  "My Team": "/team-overview",
  "Weekly Plan": "/weekly-plan",
  People: "/people",
  Today: "/today",
  "This Week": "/this-week",
  Inbox: "/inbox",
  Projects: "/projects",
  QA: "/qa-dashboard",
  Settings: "/settings",
};

async function signIn(page: Page, userId: string) {
  const res = await page.request.post("/api/auth/mock-signin", { data: { userId } });
  expect(res.ok(), `mock-signin failed for ${userId}: ${res.status()}`).toBeTruthy();
}

function navLink(page: Page, href: string) {
  return page.getByRole("navigation", { name: "Main" }).locator(`a[href="${href}"]`);
}

for (const persona of PERSONAS) {
  test.describe(`${persona.name} (${persona.role})`, () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test.beforeAll(() => {
      fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
    });

    test("sidebar shows exactly the items this role may see", async ({ page }) => {
      await signIn(page, persona.id);
      await page.goto("/today");

      const nav = page.getByRole("navigation", { name: "Main" });
      await expect(nav).toBeVisible();

      for (const label of persona.expected) {
        await expect(navLink(page, NAV_HREF[label]), label).toBeVisible();
      }
      for (const label of persona.forbidden) {
        await expect(navLink(page, NAV_HREF[label]), label).toHaveCount(0);
      }
    });

    test("every visible nav item loads without an error page", async ({ page }) => {
      test.setTimeout(120_000);
      await signIn(page, persona.id);

      for (const label of persona.expected) {
        const href = NAV_HREF[label];
        await page.goto("/today");
        if (href !== "/today") {
          await navLink(page, href).click();
          await page.waitForURL((u) => u.pathname === href, { timeout: 20000 });
        }

        // Gated pages render the custom 404 body with a 200 status, so the
        // reliable signal is the not-found copy, not the status code.
        const main = page.locator("#main-content");
        await expect(main, `${label} (${href})`).toBeVisible();
        await expect(page.getByText("Page not found", { exact: true }), `${label} (${href})`).toHaveCount(0);
        // Pages stream a loading skeleton first; wait for real content.
        await expect
          .poll(async () => (await main.textContent())?.trim().length ?? 0, {
            message: `${label} (${href}) rendered no content`,
            timeout: 20000,
          })
          .toBeGreaterThan(20);
      }
    });

    test("command palette opens and lists this role's destinations", async ({ page }) => {
      await signIn(page, persona.id);
      await page.goto("/today");

      await page.keyboard.press("Control+k");
      const dialog = page.getByRole("dialog", { name: "Command palette" });
      await expect(dialog).toBeVisible();
      await expect(page.getByRole("textbox", { name: "Search commands" })).toBeFocused();

      for (const label of persona.expected) {
        await expect(dialog.getByRole("button", { name: new RegExp(`^${label}$`) })).toBeVisible();
      }

      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
    });

    test("screenshots: phone, tablet, desktop dark, desktop light", async ({ page }) => {
      test.slow();

      const viewports = [
        { width: 390, height: 844, tag: "390-dark", theme: "dark" as const },
        { width: 820, height: 1180, tag: "820-dark", theme: "dark" as const },
        { width: 1440, height: 900, tag: "1440-dark", theme: "dark" as const },
        { width: 1440, height: 900, tag: "1440-light", theme: "light" as const },
      ];

      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await signIn(page, persona.id);
        await page.addInitScript((t) => window.localStorage.setItem("kept-theme", t), vp.theme);
        await page.goto("/today");
        await page.waitForLoadState("networkidle");
        await page.screenshot({
          path: path.join(SCREENSHOTS_DIR, `${persona.slug}-${vp.tag}.png`),
          fullPage: false,
        });
      }
    });
  });
}
