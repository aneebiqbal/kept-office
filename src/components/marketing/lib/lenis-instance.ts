import type Lenis from "lenis";

/**
 * Module-level Lenis singleton so GSAP ScrollTrigger consumers
 * can sync with the smooth scroller without importing GSAP here.
 */
let instance: Lenis | null = null;

export function setLenisInstance(lenis: Lenis | null) {
  instance = lenis;
}

export function getLenisInstance() {
  return instance;
}
