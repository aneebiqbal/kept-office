import { chromium } from "@playwright/test";

/**
 * Deep visual QA for the five focus sections at 375 / 1280 / 1440.
 * Programmatic geometry checks: overlap, clipping, offscreen content,
 * tap-target sizes, stacking, and section-specific invariants.
 */

const BASE = process.argv[2] ?? "http://localhost:3199";
const VIEWPORTS = [375, 1280, 1440] as const;

let failures = 0;
function fail(msg: string) {
  failures++;
  console.log(`  ✗ ${msg}`);
}
function pass(msg: string) {
  console.log(`  ✓ ${msg}`);
}

async function main() {
  const browser = await chromium.launch();

  for (const width of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    await page.goto(BASE, { waitUntil: "networkidle" });
    await page.waitForTimeout(2500);
    console.log(`\n=== ${width}px ===`);

    /* ---------- Global: text clipping ---------- */
    const clipped = await page.evaluate(() => {
      const bad: string[] = [];
      document.querySelectorAll<HTMLElement>("p, h1, h2, h3, span, a, button").forEach((el) => {
        if (el.closest("[data-clip-ok]")) return;
        const style = getComputedStyle(el);
        if (style.display === "none") return;
        // Skip intentional truncation
        if (style.textOverflow === "ellipsis") return;
        if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0) {
          const text = (el.textContent || "").trim().slice(0, 40);
          if (text) bad.push(`${el.tagName} "${text}" (${el.scrollWidth}>${el.clientWidth})`);
        }
      });
      return bad;
    });
    if (clipped.length) clipped.forEach((c) => fail(`clipped text: ${c}`));
    else pass("no clipped text");

    /* ---------- Hero ---------- */
    const hero = await page.evaluate(() => {
      const h1 = document.querySelector("h1");
      // The hero CTA lives inside <main>; the navbar has its own.
      const cta = document.querySelector('main [data-analytics="hero_cta"]');
      const frame = document.querySelector(".hero-frame-enter");
      if (!h1 || !cta || !frame) return { error: "hero elements missing" };
      const h1r = h1.getBoundingClientRect();
      const ctar = cta.getBoundingClientRect();
      const fr = frame.getBoundingClientRect();
      return {
        h1: { top: Math.round(h1r.top), height: Math.round(h1r.height) },
        cta: { height: Math.round(ctar.height), top: Math.round(ctar.top) },
        frame: { top: Math.round(fr.top), width: Math.round(fr.width) },
        ctaBelowH1: ctar.top > h1r.bottom - 10,
        frameBelowCta: fr.top > ctar.bottom - 40,
        h1Visible: h1r.height > 30 && h1r.top >= 0,
      };
    });
    if ("error" in hero) fail(`hero: ${hero.error}`);
    else {
      if (hero.ctaBelowH1) {
        pass("hero: CTA below headline");
      } else {
        fail("hero: CTA overlaps headline");
      }
      if (hero.frameBelowCta) {
        pass("hero: canvas below CTAs");
      } else {
        fail("hero: canvas overlaps CTAs");
      }
      if (hero.h1Visible) {
        pass("hero: headline visible in viewport");
      } else {
        fail("hero: headline not visible");
      }
      if (hero.cta.height >= 40) {
        pass(`hero: CTA tap target ${hero.cta.height}px`);
      } else {
        fail(`hero: CTA tap target too small (${hero.cta.height}px)`);
      }
    }

    /* ---------- Problem section (pinned on desktop) ---------- */
    await page.locator("#how-it-works").scrollIntoViewIfNeeded();
    await page.waitForTimeout(2000);
    if (width >= 1024) {
      const problem = await page.evaluate(() => {
        const section = document.querySelector("#how-it-works")!;
        const stage = section.querySelector(".relative.mt-14");
        const kept = section.querySelector(".shadow-xl");
        const msg = section.querySelector("p.mt-12");
        const pinSpacer = document.querySelector(".pin-spacer");
        return {
          pinSpacer: !!pinSpacer,
          stageBounded:
            !!stage &&
            stage.getBoundingClientRect().width <= window.innerWidth &&
            stage.getBoundingClientRect().height > 100,
          keptVisible: !!kept && getComputedStyle(kept).opacity !== "0",
          msgInFlow: !!msg && !!msg.parentElement,
        };
      });
      if (problem.pinSpacer) {
        pass("problem: GSAP pin active");
      } else {
        fail("problem: pin-spacer missing");
      }
      if (problem.stageBounded) {
        pass("problem: stage within viewport width");
      } else {
        fail("problem: stage overflows");
      }
      if (problem.keptVisible) {
        pass("problem: converged card visible");
      } else {
        fail("problem: converged card invisible");
      }
    } else {
      const mobileProblem = await page.evaluate(() => {
        const cards = document.querySelectorAll("#how-it-works .lg\\:hidden .rounded-xl");
        return { fragmentCount: cards.length };
      });
      if (mobileProblem.fragmentCount >= 4) {
        pass(`problem: ${mobileProblem.fragmentCount} static fragments (mobile layout)`);
      } else {
        fail("problem: mobile fragments missing");
      }
    }

    /* ---------- Knowledge import ---------- */
    await page.locator("#product").scrollIntoViewIfNeeded();
    await page.waitForTimeout(4200); // let the one-shot pipeline play
    const knowledge = await page.evaluate(() => {
      const section = document.querySelector("#product")!;
      const categories = Array.from(section.querySelectorAll(".grid.mt-7 > div"));
      const brief = Array.from(section.querySelectorAll("div")).find((d) =>
        d.textContent?.includes("Project Brief"),
      );
      const allVisible = categories.every((c) => getComputedStyle(c).opacity !== "0");
      return {
        categoryCount: categories.length,
        allVisible,
        briefVisible: !!brief && getComputedStyle(brief).opacity !== "0",
        overflowRight: categories.some(
          (c) => c.getBoundingClientRect().right > window.innerWidth + 1,
        ),
      };
    });
    if (knowledge.categoryCount === 6) {
      pass("knowledge: 6 categories rendered");
    } else {
      fail(`knowledge: expected 6 categories, got ${knowledge.categoryCount}`);
    }
    if (knowledge.allVisible) {
      pass("knowledge: all categories visible after sequence");
    } else {
      fail("knowledge: categories stuck hidden");
    }
    if (knowledge.briefVisible) {
      pass("knowledge: project brief visible");
    } else {
      fail("knowledge: brief stuck hidden");
    }
    if (knowledge.overflowRight) {
      fail("knowledge: categories overflow viewport");
    } else {
      pass("knowledge: no overflow");
    }

    /* ---------- Client intelligence (dark) ---------- */
    const intel = page.locator("#today ~ section.theme-dark, section.theme-dark").first();
    await intel.scrollIntoViewIfNeeded();
    await page.waitForTimeout(4500); // staged reveal
    const intelState = await page.evaluate(() => {
      const section = document.querySelector("section.theme-dark")!;
      const isDark = getComputedStyle(section).backgroundColor;
      const cards = Array.from(section.querySelectorAll(".space-y-2\\.5 > div"));
      const reply = Array.from(section.querySelectorAll("div")).find((d) =>
        d.textContent?.includes("Draft reply"),
      );
      const claims = Array.from(section.querySelectorAll("div")).filter((d) =>
        d.textContent?.includes("Supported"),
      );
      const withinViewport = cards.every(
        (c) => c.getBoundingClientRect().right <= window.innerWidth + 1,
      );
      return {
        bg: isDark,
        cardCount: cards.length,
        cardsWithinViewport: withinViewport,
        replyVisible: !!reply,
        claimCount: claims.length,
        contextVisible: cards.every((c) => getComputedStyle(c).opacity !== "0"),
      };
    });
    if (intelState.cardCount === 3) {
      pass("intel: 3 context cards");
    } else {
      fail(`intel: expected 3 context cards, got ${intelState.cardCount}`);
    }
    if (intelState.cardsWithinViewport) {
      pass("intel: context within viewport");
    } else {
      fail("intel: context overflows viewport");
    }
    if (intelState.replyVisible) {
      pass("intel: draft reply rendered");
    } else {
      fail("intel: draft reply missing");
    }
    if (intelState.contextVisible) {
      pass("intel: context cards visible after reveal");
    } else {
      fail("intel: context stuck hidden");
    }
    /* ---------- Final CTA ---------- */
    await page
      .locator('[data-analytics="final_cta"]')
      .scrollIntoViewIfNeeded();
    await page.waitForTimeout(1200);
    const finalCta = await page.evaluate(() => {
      const btn = document.querySelector('[data-analytics="final_cta"]')!;
      const r = btn.getBoundingClientRect();
      const section = btn.closest("section")!;
      const sr = section.getBoundingClientRect();
      // The CTA is a pair (primary + sign-in) — measure the group center.
      const group = btn.parentElement!;
      const gr = group.getBoundingClientRect();
      const groupCentered =
        Math.abs(gr.left + gr.width / 2 - (sr.left + sr.width / 2)) < 40;
      return {
        height: Math.round(r.height),
        groupCentered,
        withinSection: r.top >= sr.top && r.bottom <= sr.bottom + 200,
        visible: r.width > 0,
      };
    });
    if (finalCta.visible) {
      pass("final CTA: visible");
    } else {
      fail("final CTA: not visible");
    }
    if (finalCta.height >= 40) {
      pass(`final CTA: tap target ${finalCta.height}px`);
    } else {
      fail("final CTA: target too small");
    }
    if (finalCta.groupCentered) {
      pass("final CTA: button group centered");
    } else {
      fail("final CTA: group off-center");
    }
    /* ---------- Nav stacking above content ---------- */
    const navZ = await page.evaluate(() => {
      const header = document.querySelector("header.fixed");
      return header ? getComputedStyle(header).zIndex : "-1";
    });
    if (Number(navZ) >= 40) {
      pass(`nav: z-index ${navZ} above content`);
    } else {
      fail(`nav: z-index ${navZ} too low`);
    }
    await page.close();
  }

  await browser.close();
  console.log(failures === 0 ? "\nALL VISUAL QA CHECKS PASSED" : `\n${failures} VISUAL QA FAILURES`);
  process.exit(failures === 0 ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
