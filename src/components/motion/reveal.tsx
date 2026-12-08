"use client";

import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { motionDuration, motionEase, revealViewport, revealDistance } from "./motion-tokens";

interface RevealProps {
  children: ReactNode;
  className?: string;
  /** Seconds to delay the reveal. */
  delay?: number;
  /** Travel distance in px. Defaults to 16. */
  y?: number;
  /** Reveal style. `rise` = fade + translate, `mask` = clip wipe, `fade` = opacity only. */
  variant?: "rise" | "mask" | "fade";
  as?: "div" | "section" | "span" | "li" | "h2" | "p";
}

const motionTags = {
  div: motion.div,
  section: motion.section,
  span: motion.span,
  li: motion.li,
  h2: motion.h2,
  p: motion.p,
} as const;

/**
 * Quiet in-view reveal. Rises a short distance and fades in.
 * Honors prefers-reduced-motion by rendering content visible immediately.
 */
export function Reveal({
  children,
  className,
  delay = 0,
  y = revealDistance.md,
  variant = "rise",
  as = "div",
}: RevealProps) {
  const reduce = useReducedMotion();
  const Comp = motionTags[as];

  if (reduce) {
    const Static = as;
    return <Static className={className}>{children}</Static>;
  }

  if (variant === "mask") {
    return (
      <Comp
        className={className}
        data-reveal
        initial={{ opacity: 0, clipPath: "inset(0 0 100% 0)" }}
        whileInView={{ opacity: 1, clipPath: "inset(0 0 0% 0)" }}
        viewport={revealViewport}
        transition={{ duration: motionDuration.slower, delay, ease: motionEase.enter }}
      >
        {children}
      </Comp>
    );
  }

  const hidden = variant === "rise" ? { opacity: 0, y } : { opacity: 0 };

  return (
    <Comp
      className={className}
      data-reveal
      initial={hidden}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={revealViewport}
      transition={{ duration: motionDuration.slow, delay, ease: motionEase.enter }}
    >
      {children}
    </Comp>
  );
}
