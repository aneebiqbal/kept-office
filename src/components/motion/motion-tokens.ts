/**
 * Centralized motion tokens for the marketing site.
 * Use these everywhere — never scatter raw durations/easings through components.
 */

export const motionDuration = {
  instant: 0.12,
  fast: 0.2,
  normal: 0.4,
  slow: 0.65,
  slower: 0.9,
} as const;

export const motionEase = {
  /** Primary ease — decelerating, calm, confident. */
  standard: [0.16, 1, 0.3, 1] as const,
  /** Entrances share the standard curve. */
  enter: [0.16, 1, 0.3, 1] as const,
  /** Exits accelerate slightly. */
  exit: [0.65, 0, 0.35, 1] as const,
  /** Nearly linear — for scrub-linked motion where the scroll position drives timing. */
  scrub: [0.4, 0, 0.2, 1] as const,
};

export const motionSpring = {
  /** Soft settle — cards, sheets, layout shifts. */
  soft: { type: "spring", stiffness: 140, damping: 22, mass: 1 } as const,
  /** Snappy — buttons, toggles, small UI feedback. */
  snappy: { type: "spring", stiffness: 480, damping: 34, mass: 1 } as const,
};

/** Standard viewport config for in-view reveals. */
export const revealViewport = {
  once: true,
  margin: "-72px 0px -72px 0px",
} as const;

/** Distance (px) elements travel on standard reveals — small, quiet. */
export const revealDistance = {
  sm: 8,
  md: 16,
  lg: 28,
} as const;
