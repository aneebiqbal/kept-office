"use client";

import { motion, useReducedMotion } from "motion/react";
import { GitPullRequest, MessageSquare, ListChecks } from "lucide-react";
import { SectionHeader } from "./lib/section-header";
import { Reveal } from "@/components/motion/reveal";
import { motionEase, revealViewport } from "@/components/motion/motion-tokens";
import { cn } from "@/lib/utils";
import { TOOL_CARDS, TRADITIONAL_TOOLS, KEPT_PILLARS } from "./lib/marketing-data";

/**
 * Differentiation — "Not another task manager."
 * Three fragmented tool cards connect (literally, via drawn SVG paths)
 * into one Kept project state. Respectful to competitors: they each
 * know their domain; Kept knows how they connect for execution.
 */

const TOOL_ICONS: Record<string, typeof GitPullRequest> = {
  linear: ListChecks,
  slack: MessageSquare,
  github: GitPullRequest,
};

const CONNECTED_ROWS = [
  { text: "Complete authentication module", source: "Linear", chip: "task" },
  { text: "“Can this be live Friday?”", source: "Slack", chip: "client" },
  { text: "PR #218 · OTP flow", source: "GitHub", chip: "evidence" },
] as const;

const CHIP_STYLES: Record<string, string> = {
  task: "border-info-border bg-info-bg text-info",
  client: "border-warning-border bg-warning-bg text-warning",
  evidence: "border-success-border bg-success-bg text-success",
};

export function Differentiation() {
  const reduce = useReducedMotion();

  const pathVariants = (delay: number) =>
    reduce
      ? {}
      : {
          variants: {
            hidden: { pathLength: 0, opacity: 0.2 },
            visible: {
              pathLength: 1,
              opacity: 1,
              transition: { duration: 0.9, ease: motionEase.enter, delay },
            },
          },
        };

  return (
    <section id="for-teams" className="relative bg-canvas py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeader
          eyebrow="Why Kept"
          title="Not another task manager."
          body="Your tools each hold a piece of the truth. Kept is the layer that connects them into execution."
        />

        {/* Convergence visualization */}
        <motion.div
          className="mx-auto mt-16 max-w-3xl"
          initial="hidden"
          whileInView="visible"
          viewport={revealViewport}
        >
          {/* Tool cards */}
          <div className="grid grid-cols-3 gap-3 sm:gap-6">
            {TOOL_CARDS.map((tool, i) => {
              const Icon = TOOL_ICONS[tool.id];
              return (
                <motion.div
                  key={tool.id}
                  className="rounded-xl border border-border bg-surface px-3 py-4 text-center shadow-sm sm:px-5"
                  variants={
                    reduce
                      ? undefined
                      : {
                          hidden: { opacity: 0, y: 16 },
                          visible: {
                            opacity: 1,
                            y: 0,
                            transition: { duration: 0.5, ease: motionEase.enter, delay: i * 0.12 },
                          },
                        }
                  }
                >
                  <span className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg bg-surface-muted text-text-muted">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <p className="mt-2.5 text-[13px] font-semibold text-text">{tool.tool}</p>
                  <p className="text-[11.5px] text-text-muted">knows {tool.knows}</p>
                </motion.div>
              );
            })}
          </div>

          {/* Converging paths */}
          <svg
            className="mx-auto block h-20 w-full max-w-md sm:h-24"
            viewBox="0 0 600 120"
            fill="none"
            aria-hidden="true"
          >
            <motion.path
              d="M 100 0 C 100 60, 240 60, 300 120"
              stroke="hsl(var(--border-strong))"
              strokeWidth="1.5"
              {...pathVariants(0.5)}
            />
            <motion.path
              d="M 300 0 L 300 120"
              stroke="hsl(var(--border-strong))"
              strokeWidth="1.5"
              {...pathVariants(0.65)}
            />
            <motion.path
              d="M 500 0 C 500 60, 360 60, 300 120"
              stroke="hsl(var(--border-strong))"
              strokeWidth="1.5"
              {...pathVariants(0.8)}
            />
          </svg>

          {/* The connected project state */}
          <motion.div
            className="mx-auto max-w-md"
            variants={
              reduce
                ? undefined
                : {
                    hidden: { opacity: 0, y: 20, scale: 0.97 },
                    visible: {
                      opacity: 1,
                      y: 0,
                      scale: 1,
                      transition: { duration: 0.6, ease: motionEase.enter, delay: 1.2 },
                    },
                  }
            }
          >
            <div className="overflow-hidden rounded-xl border border-primary/30 bg-surface shadow-lg">
              <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary">
                    <span className="text-[9px] font-bold text-primary-foreground">K</span>
                  </div>
                  <p className="text-[13px] font-semibold text-text">Mythos · one project state</p>
                </div>
              </div>
              <div className="space-y-2 p-3.5">
                {CONNECTED_ROWS.map((row) => (
                  <div
                    key={row.text}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface px-3 py-2.5"
                  >
                    <p className="min-w-0 truncate text-[12.5px] font-medium text-text">
                      {row.text}
                    </p>
                    <span
                      className={cn(
                        "flex-shrink-0 rounded-md border px-2 py-[2px] font-mono text-[9.5px] font-medium uppercase tracking-wide",
                        CHIP_STYLES[row.chip],
                      )}
                    >
                      {row.source}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <p className="mt-5 text-center text-[15px] font-medium text-text">
              Kept knows <span className="text-primary">how they connect.</span>
            </p>
          </motion.div>
        </motion.div>

        {/* Comparison */}
        <div className="mx-auto mt-24 grid max-w-3xl gap-5 sm:grid-cols-2">
          <Reveal variant="mask">
            <div className="h-full rounded-2xl border border-border bg-surface p-6">
              <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-text-muted">
                Traditional tools
              </p>
              <ul className="mt-5 space-y-3">
                {TRADITIONAL_TOOLS.map((item) => (
                  <li key={item} className="flex items-center gap-2.5 text-[14px] text-text-muted">
                    <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-text-faint" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
              <p className="mt-5 border-t border-border-subtle pt-4 text-[12.5px] leading-relaxed text-text-muted">
                Status lives in comments. Context lives nowhere.
              </p>
            </div>
          </Reveal>

          <Reveal variant="mask" delay={0.12}>
            <div className="relative h-full overflow-hidden rounded-2xl border border-primary/30 bg-surface p-6 shadow-md">
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-primary-subtle to-transparent"
                aria-hidden="true"
              />
              <p className="relative font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-primary">
                Kept
              </p>
              <ul className="relative mt-5 space-y-3">
                {KEPT_PILLARS.map((item) => (
                  <li key={item} className="flex items-center gap-2.5 text-[14px] font-medium text-text">
                    <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
              <p className="relative mt-5 border-t border-border-subtle pt-4 text-[12.5px] leading-relaxed text-text-muted">
                Execution status with evidence behind it.
              </p>
            </div>
          </Reveal>
        </div>

        <Reveal delay={0.15}>
          <p className="mx-auto mt-12 max-w-xl text-center text-[15px] leading-relaxed text-text-secondary">
            Kept doesn’t replace GitHub or your client channels.{" "}
            <span className="font-medium text-text">
              It connects what they mean for execution.
            </span>
          </p>
        </Reveal>
      </div>
    </section>
  );
}
