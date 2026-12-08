"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import { useReducedMotion } from "motion/react";
import { setLenisInstance } from "./lib/lenis-instance";

/**
 * Smooth scrolling for the marketing page.
 * - One instance, mounted at the marketing root.
 * - Disabled entirely under prefers-reduced-motion.
 * - Anchor links route through Lenis with a nav-height offset.
 * - Nearly invisible: light smoothing, native keyboard/touch behavior preserved.
 */
export function SmoothScroll({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) return;

    const lenis = new Lenis({
      duration: 0.9,
      // Gentle wheel multiplier keeps the feel close to native.
      wheelMultiplier: 0.85,
      touchMultiplier: 1.4,
      // Native touch scrolling — no synthetic smooth on mobile.
      syncTouch: false,
      easing: (t: number) => 1 - Math.pow(1 - t, 3),
    });

    setLenisInstance(lenis);

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    // Smooth anchor navigation with sticky-nav offset.
    // Deferred one frame so sibling React state (e.g. a closing mobile menu
    // releasing its body scroll lock) settles before the scroll starts.
    const onClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
      if (!anchor) return;
      const hash = anchor.getAttribute("href");
      if (!hash || hash === "#") return;
      const target = document.querySelector(hash);
      if (!target) return;
      e.preventDefault();
      requestAnimationFrame(() => {
        lenis.scrollTo(target as HTMLElement, { offset: -88 });
        history.pushState(null, "", hash);
      });
    };
    document.addEventListener("click", onClick);

    return () => {
      document.removeEventListener("click", onClick);
      cancelAnimationFrame(rafId);
      lenis.destroy();
      setLenisInstance(null);
    };
  }, [reduce]);

  return <>{children}</>;
}
