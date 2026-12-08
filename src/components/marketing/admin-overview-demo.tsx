"use client";

import { motion, useReducedMotion } from "motion/react";
import { CheckCircle2, AlertCircle, CalendarClock, MessageSquare } from "lucide-react";
import { ProductFrame } from "@/components/motion/product-frame";
import { SectionHeader } from "./lib/section-header";
import { motionEase, motionDuration, revealViewport } from "@/components/motion/motion-tokens";
import { cn } from "@/lib/utils";
import { ADMIN_STATS, ADMIN_ROWS, avatarTone } from "./lib/marketing-data";

/**
 * Admin command center — the story loop closes.
 * Team rows settle into their execution state as the section enters view.
 */
export function AdminOverviewDemo() {
  const reduce = useReducedMotion();

  const rowVariants = (i: number) =>
    reduce
      ? {}
      : {
          variants: {
            hidden: { opacity: 0, y: 14 },
            visible: {
              opacity: 1,
              y: 0,
              transition: { duration: 0.5, ease: motionEase.enter, delay: 0.3 + i * 0.14 },
            },
          },
        };

  return (
    <section id="visibility" className="relative bg-canvas py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeader
          eyebrow="Leadership visibility"
          title="See the whole team without asking for status."
          body="One view shows what changed today, what’s blocked, and what’s due to clients — across every project, without a single “any updates?” message."
        />

        <motion.div
          className="mx-auto mt-14 max-w-4xl"
          initial="hidden"
          whileInView="visible"
          viewport={revealViewport}
        >
          <ProductFrame page="overview" contentClassName="min-h-[420px]">
            <div className="space-y-4">
              {/* Stats */}
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                {ADMIN_STATS.map((stat, i) => (
                  <motion.div
                    key={stat.id}
                    className="rounded-xl border border-border-subtle bg-surface p-3.5"
                    {...rowVariants(i * 0.5)}
                  >
                    <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-text-muted">
                      {stat.label}
                    </p>
                    <p
                      className={cn(
                        "mt-1 text-[22px] font-semibold tracking-tight",
                        stat.tone === "success" && "text-success",
                        stat.tone === "danger" && "text-danger",
                        stat.tone === "warning" && "text-warning",
                        stat.tone === "info" && "text-info",
                      )}
                    >
                      {stat.value}
                    </p>
                    <p className="text-[10.5px] text-text-muted">{stat.hint}</p>
                  </motion.div>
                ))}
              </div>

              {/* Team rows */}
              <div className="space-y-2.5">
                <p className="pt-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">
                  Team today · after day close
                </p>
                {ADMIN_ROWS.map((row, i) => (
                  <motion.div
                    key={row.id}
                    className="rounded-xl border border-border-subtle bg-surface px-4 py-3 shadow-sm"
                    {...rowVariants(2 + i)}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={cn(
                            "flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                            avatarTone(row.id),
                          )}
                        >
                          {row.name.charAt(0)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-semibold text-text">{row.name}</p>
                          <p className="truncate text-[11.5px] text-text-muted">{row.week}</p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "flex-shrink-0 rounded-md border px-2.5 py-1 text-[10.5px] font-medium",
                          row.tone === "success" && "border-success-border bg-success-bg text-success",
                          row.tone === "danger" && "border-danger-border bg-danger-bg text-danger",
                          row.tone === "warning" && "border-warning-border bg-warning-bg text-warning",
                        )}
                      >
                        {row.status}
                      </span>
                    </div>
                    {row.blocker && (
                      <div className="mt-2.5 flex items-center gap-2 rounded-lg bg-danger-bg px-3 py-2 text-[11.5px] text-danger">
                        <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
                        {row.blocker}
                      </div>
                    )}
                  </motion.div>
                ))}
              </div>

              {/* Commitments + inbox strip */}
              <motion.div
                className="grid min-w-0 gap-2.5 sm:grid-cols-2"
                {...rowVariants(6)}
              >
                <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-border-subtle bg-surface px-4 py-3">
                  <CalendarClock className="h-4 w-4 flex-shrink-0 text-warning" aria-hidden="true" />
                  <p className="min-w-0 flex-1 truncate text-[12px] text-text-secondary">
                    <span className="font-medium text-text">2 commitments due</span> · updated
                    Mythos build, Relay demo
                  </p>
                </div>
                <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-border-subtle bg-surface px-4 py-3">
                  <MessageSquare className="h-4 w-4 flex-shrink-0 text-info" aria-hidden="true" />
                  <p className="min-w-0 flex-1 truncate text-[12px] text-text-secondary">
                    <span className="font-medium text-text">1 client message</span> · needs a
                    response
                  </p>
                </div>
              </motion.div>

              {/* All accounted line */}
              <motion.div
                className="flex items-center gap-2.5 rounded-xl border border-success-border bg-success-bg px-4 py-3"
                {...rowVariants(6.5)}
              >
                <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-success" aria-hidden="true" />
                <p className="text-[12.5px] font-medium text-success">
                  Every person accounted for. Every commitment tracked.
                </p>
              </motion.div>
            </div>
          </ProductFrame>

          <motion.p
            className="mt-5 text-center text-[13px] text-text-muted"
            variants={
              reduce
                ? undefined
                : {
                    hidden: { opacity: 0 },
                    visible: {
                      opacity: 1,
                      transition: { duration: motionDuration.normal, delay: 1.4 },
                    },
                  }
            }
          >
            This is the loop: plan → execute → account → see. Every day, automatically.
          </motion.p>
        </motion.div>
      </div>
    </section>
  );
}
