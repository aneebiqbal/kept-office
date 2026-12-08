"use client";

import { Children } from "react";
import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { motionDuration, motionEase, revealViewport } from "./motion-tokens";

interface StaggerProps {
  children: ReactNode;
  className?: string;
  /** Seconds between each child. */
  interval?: number;
  /** Extra delay before the first child starts. */
  delay?: number;
  /** Travel distance in px. */
  y?: number;
}

/**
 * Staggers direct children reveals. Children should be plain elements —
 * this component animates a wrapper around each child.
 */
export function Stagger({ children, className, interval = 0.08, delay = 0, y = 14 }: StaggerProps) {
  const reduce = useReducedMotion();

  if (reduce) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial="hidden"
      whileInView="visible"
      viewport={revealViewport}
      variants={{
        hidden: {},
        visible: { transition: { staggerChildren: interval, delayChildren: delay } },
      }}
    >
      {Children.map(children, (child, i) => (
        <motion.div
          key={i}
          data-reveal
          variants={{
            hidden: { opacity: 0, y },
            visible: {
              opacity: 1,
              y: 0,
              transition: { duration: motionDuration.slow, ease: motionEase.enter },
            },
          }}
        >
          {child}
        </motion.div>
      ))}
    </motion.div>
  );
}
