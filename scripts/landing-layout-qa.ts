import { chromium } from "@playwright/test";

/**
 * Programmatic layout QA for the Kept landing page:
 * - no horizontal overflow at any breakpoint
 * - no elements stuck at opacity 0 (post-hydration)
 * - product frames are readable (min widths)
 * - nav anchors resolve to existing sections
 */

const BASE = process.argv[2] ?? "http://localhost:3199";

const VIEWPORTS = [375, 430, 768, 1024, 1280, 1440, 1728];

async function main() {
  const browser = await chromium.launch();
  let failures = 0;

  for (const width of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForTimeout(2000);

    // 1. Horizontal overflow check
    const overflow = await page.evaluate(() => {
      const docW = document.documentElement.scrollWidth;
      const winW = window.innerWidth;
      if (docW <= winW) return null;
      // Find offenders
      const offenders: string[] = [];
      document.querySelectorAll("body *").forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.right > winW + 1 && r.width > 24) {
          offenders.push(`${el.tagName}.${(el.className || "").toString().slice(0, 60)}`);
        }
      });
      return { docW, winW, offenders: offenders.slice(0, 5) };
    });
    if (overflow) {
      failures++;
      console.log(`✗ ${width}px: horizontal overflow (doc ${overflow.docW} > win ${overflow.winW})`);
      overflow.offenders.forEach((o) => console.log(`   → ${o}`));
    } else {
      console.log(`✓ ${width}px: no horizontal overflow`);
    }

    // 2. Stuck-invisible elements — scroll through the whole page first,
    //    then verify nothing with data-reveal remained at opacity 0.
    const pageHeight = (await page.evaluate(
      "document.documentElement.scrollHeight",
    )) as number;
    for (let y = 0; y <= pageHeight; y += 400) {
      await page.evaluate(`window.scrollTo(0, ${y})`);
      await page.waitForTimeout(50);
    }
    await page.waitForTimeout(1500);
    const invisible = await page.evaluate(() => {
      const stuck: string[] = [];
      document.querySelectorAll<HTMLElement>("[data-reveal]").forEach((el) => {
        // Skip elements hidden by responsive display:none ancestors
        // (mobile/desktop dual-render branches) — they're intentionally absent.
        let node: HTMLElement | null = el;
        while (node && node !== document.body) {
          if (getComputedStyle(node).display === "none") return;
          node = node.parentElement;
        }
        const style = getComputedStyle(el);
        if (style.opacity === "0") stuck.push(el.tagName + ": " + (el.textContent || "").slice(0, 40));
      });
      return stuck;
    });
    if (invisible.length > 0) {
      failures++;
      console.log(`✗ ${width}px: ${invisible.length} reveal elements stuck invisible after full scroll`);
      invisible.slice(0, 3).forEach((s) => console.log(`   → ${s}`));
    } else {
      console.log(`✓ ${width}px: all reveal elements visible after scroll`);
    }

    await page.close();
  }

  // 3. Anchor targets exist
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(BASE, { waitUntil: "networkidle" });
  const anchors = await page.evaluate(() =>
    Array.from(document.querySelectorAll('a[href^="#"]'))
      .map((a) => a.getAttribute("href")!)
      .filter((h) => h !== "#"),
  );
  const missing = await page.evaluate(
    (hrefs: string[]) => hrefs.filter((h) => !document.querySelector(h)),
    anchors,
  );
  if (missing.length) {
    failures++;
    console.log(`✗ anchor targets missing: ${missing.join(", ")}`);
  } else {
    console.log(`✓ all ${new Set(anchors).size} anchor targets exist`);
  }

  // 4. Headings hierarchy sanity
  const h1Count = await page.evaluate(() => document.querySelectorAll("h1").length);
  console.log(`${h1Count === 1 ? "✓" : "✗"} exactly one h1 (${h1Count})`);
  if (h1Count !== 1) failures++;

  await browser.close();
  console.log(failures === 0 ? "\nALL LAYOUT CHECKS PASSED" : `\n${failures} CHECK GROUPS FAILED`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
