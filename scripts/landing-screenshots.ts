import { chromium, devices } from "@playwright/test";
import { mkdirSync } from "fs";

/**
 * Visual QA screenshot capture for the Kept landing page.
 * Usage: npx tsx scripts/landing-screenshots.ts [baseUrl]
 */

const BASE = process.argv[2] ?? "http://localhost:3199";
const OUT = "screenshots/landing";
mkdirSync(OUT, { recursive: true });

const VIEWPORTS: Array<{ name: string; width: number; height: number }> = [
  { name: "375", width: 375, height: 812 },
  { name: "768", width: 768, height: 1024 },
  { name: "1280", width: 1280, height: 800 },
  { name: "1728", width: 1728, height: 1000 },
];

const SECTIONS = [
  { id: "hero", selector: "" },
  { id: "problem", selector: "#how-it-works" },
  { id: "knowledge", selector: "#product" },
  { id: "weekly", selector: "#product ~ section:nth-of-type(2)" },
  { id: "final", selector: "footer" },
];

async function main() {
  const browser = await chromium.launch();

  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      ...(vp.width === 375 ? { ...devices["iPhone 13"], viewport: { width: 375, height: 812 } } : {}),
    });
    const page = await context.newPage();
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForTimeout(2500);

    // Full page
    await page.screenshot({ path: `${OUT}/full-${vp.name}.png`, fullPage: true });

    // Hero (viewport)
    await page.screenshot({ path: `${OUT}/hero-${vp.name}.png` });

    // Section screenshots (desktop only for speed)
    if (vp.width >= 1280) {
      for (const s of SECTIONS) {
        if (!s.selector) continue;
        try {
          const el = page.locator(s.selector).first();
          await el.scrollIntoViewIfNeeded({ timeout: 5000 });
          await page.waitForTimeout(1800);
          await page.screenshot({ path: `${OUT}/${s.id}-${vp.name}.png` });
        } catch {
          console.log(`skip ${s.id} at ${vp.name}`);
        }
      }
    }

    await context.close();
  }

  // Reduced-motion full page (desktop)
  const rmContext = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    reducedMotion: "reduce",
  });
  const rmPage = await rmContext.newPage();
  await rmPage.goto(BASE, { waitUntil: "networkidle" });
  await rmPage.waitForTimeout(1500);
  await rmPage.screenshot({ path: `${OUT}/full-reduced-motion.png`, fullPage: true });
  await rmContext.close();

  await browser.close();
  console.log(`Screenshots saved to ${OUT}/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
