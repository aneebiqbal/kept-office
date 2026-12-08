"use client";

import { useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { Check, MoonStar, ChevronRight } from "lucide-react";
import { ProductFrame } from "@/components/motion/product-frame";
import { SectionHeader } from "./lib/section-header";
import { motionSpring, motionDuration, motionEase } from "@/components/motion/motion-tokens";
import { cn } from "@/lib/utils";
import { DAY_CLOSE_TASKS, UPDATE_CHOICES } from "./lib/marketing-data";

/**
 * Day Close — "Nothing disappears overnight."
 * Interactive: clear the last pending task, then close the day.
 * The payoff is a calm, satisfying settle — no confetti.
 */
export function DayCloseDemo() {
  const reduce = useReducedMotion();
  const [cleared, setCleared] = useState<Record<string, boolean>>({});
  const [choicesOpenFor, setChoicesOpenFor] = useState<string | null>(null);
  const [dayClosed, setDayClosed] = useState(false);

  const pending = DAY_CLOSE_TASKS.filter((t) => t.state === "pending" && !cleared[t.id]);
  const allClear = pending.length === 0;

  function clearTask(id: string) {
    setChoicesOpenFor(null);
    setCleared((prev) => ({ ...prev, [id]: true }));
  }

  return (
    <section id="day-close" className="relative bg-canvas py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-[1.35fr_1fr] lg:gap-16">
          {/* Demo */}
          <div className="order-2 lg:order-1">
            <ProductFrame page="today" contentClassName="min-h-[400px]">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[13.5px] font-semibold text-text">End of day</p>
                    <p className="text-[11.5px] text-text-muted">
                      {allClear ? "Every task accounted for" : `${pending.length} task needs an update`}
                    </p>
                  </div>
                  <AnimatePresence mode="wait" initial={false}>
                    {dayClosed ? (
                      <motion.span
                        key="closed"
                        initial={reduce ? false : { opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={motionSpring.snappy}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-success-border bg-success-bg px-3 py-1.5 text-[12px] font-semibold text-success"
                      >
                        <MoonStar className="h-3.5 w-3.5" aria-hidden="true" />
                        Day closed
                      </motion.span>
                    ) : (
                      <motion.button
                        key="close"
                        type="button"
                        exit={reduce ? undefined : { opacity: 0, scale: 0.94 }}
                        disabled={!allClear}
                        onClick={() => setDayClosed(true)}
                        className={cn(
                          "inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-[12.5px] font-medium transition-all duration-150 active:scale-[0.98]",
                          allClear
                            ? "bg-primary text-primary-foreground shadow-sm hover:bg-primary-hover"
                            : "cursor-not-allowed bg-surface-muted text-text-muted",
                        )}
                      >
                        Close your day
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </motion.button>
                    )}
                  </AnimatePresence>
                </div>

                {/* Tasks */}
                <div className="space-y-2.5">
                  {DAY_CLOSE_TASKS.map((task) => {
                    const isDone = task.state === "done" || cleared[task.id];
                    const isChoiceOpen = choicesOpenFor === task.id;
                    return (
                      <div
                        key={task.id}
                        className={cn(
                          "rounded-xl border bg-surface p-4 shadow-sm transition-colors duration-300",
                          isDone ? "border-border-subtle" : "border-warning/40",
                        )}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <AnimatePresence mode="wait" initial={false}>
                              <motion.span
                                key={isDone ? "done" : "pending"}
                                initial={reduce ? false : { scale: 0.6, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={motionSpring.snappy}
                                className={cn(
                                  "flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border",
                                  isDone
                                    ? "border-success-border bg-success-bg text-success"
                                    : "border-warning-border bg-warning-bg text-warning",
                                )}
                              >
                                {isDone ? (
                                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                ) : (
                                  <span className="h-1.5 w-1.5 rounded-full bg-warning" />
                                )}
                              </motion.span>
                            </AnimatePresence>
                            <div className="min-w-0">
                              <p
                                className={cn(
                                  "text-[13.5px] font-semibold transition-colors duration-300",
                                  isDone ? "text-text" : "text-text",
                                )}
                              >
                                {task.title}
                              </p>
                              <p className="text-[11.5px] text-text-muted">
                                {isDone ? (cleared[task.id] ? "Progress updated" : task.detail) : task.detail}
                              </p>
                            </div>
                          </div>
                          {!isDone && !isChoiceOpen && (
                            <button
                              type="button"
                              onClick={() => setChoicesOpenFor(task.id)}
                              className="flex-shrink-0 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-[11.5px] font-medium text-text transition-all duration-150 hover:bg-surface-muted active:scale-[0.98]"
                            >
                              Update
                            </button>
                          )}
                        </div>

                        {/* Inline choices */}
                        <AnimatePresence>
                          {isChoiceOpen && (
                            <motion.div
                              initial={reduce ? false : { opacity: 0, height: 0 }}
                              animate={{ opacity: 1, height: "auto" }}
                              exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
                              transition={{ duration: motionDuration.fast, ease: motionEase.enter }}
                              className="overflow-hidden"
                            >
                              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border-subtle pt-3">
                                {UPDATE_CHOICES.map((c) => (
                                  <button
                                    key={c.id}
                                    type="button"
                                    onClick={() => clearTask(task.id)}
                                    className="rounded-lg border border-border-subtle bg-surface px-3 py-1.5 text-[11.5px] font-medium text-text-secondary transition-colors hover:border-primary/40 hover:bg-primary-subtle hover:text-primary"
                                  >
                                    {c.label}
                                  </button>
                                ))}
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>

                {/* Day closed payoff */}
                <AnimatePresence>
                  {dayClosed && (
                    <motion.div
                      initial={reduce ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: motionDuration.slow, ease: motionEase.enter }}
                      className="flex items-center gap-2.5 rounded-xl border border-success-border bg-success-bg px-4 py-3"
                    >
                      <Check className="h-4 w-4 flex-shrink-0 text-success" aria-hidden="true" />
                      <p className="text-[12.5px] font-medium text-success">
                        Day closed. Tomorrow’s work is already planned.
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </ProductFrame>
            <p className="mt-4 text-center text-[13px] text-text-muted">
              Clear the last task, then close the day. That’s the whole ritual.
            </p>
          </div>

          {/* Copy */}
          <div className="order-1 lg:order-2">
            <SectionHeader
              align="left"
              eyebrow="Day close"
              title="Nothing disappears overnight."
              body="Every task gets accounted for before the day ends — progress, blockers, or an honest “no activity.” It takes seconds, and it compounds."
            />
            <div className="mt-8 space-y-4">
              {[
                "No end-of-day scramble to reconstruct what happened.",
                "Blockers surface the day they appear — not at the deadline.",
                "Leadership wakes up to truth, not silence.",
              ].map((line) => (
                <div key={line} className="flex items-start gap-3">
                  <span
                    className="mt-[7px] h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary"
                    aria-hidden="true"
                  />
                  <p className="text-[14.5px] leading-relaxed text-text-secondary">{line}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
