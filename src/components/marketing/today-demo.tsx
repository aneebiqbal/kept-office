"use client";

import { useState } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { X, Check, Calendar, AlertCircle } from "lucide-react";
import { ProductFrame } from "@/components/motion/product-frame";
import { SectionHeader } from "./lib/section-header";
import { motionSpring, motionDuration } from "@/components/motion/motion-tokens";
import { cn } from "@/lib/utils";
import { TODAY_TASKS, UPDATE_CHOICES } from "./lib/marketing-data";

/**
 * Developer Today — "Everyone knows exactly what they own."
 * Interactive micro-demo: click Update, choose Progress, and watch
 * the day’s accountability state change. Marketing-only state.
 */

type ChoiceId = (typeof UPDATE_CHOICES)[number]["id"];

const CHOICE_LABEL: Record<ChoiceId, string> = {
  progress: "Progress",
  blocked: "Blocked",
  "no-activity": "No activity",
  completed: "Completed",
};

export function TodayDemo() {
  const reduce = useReducedMotion();
  const [updates, setUpdates] = useState<Record<string, { choice: ChoiceId; note: string }>>({});
  const [sheetTaskId, setSheetTaskId] = useState<string | null>(null);
  const [choice, setChoice] = useState<ChoiceId | null>(null);
  const [note, setNote] = useState("");

  const tasks = TODAY_TASKS.map((t) => ({
    ...t,
    update: updates[t.id],
  }));
  const updatedCount = tasks.filter((t) => t.update || t.updated).length;
  const sheetTask = tasks.find((t) => t.id === sheetTaskId) ?? null;

  function submitUpdate() {
    if (!sheetTaskId || !choice) return;
    setUpdates((prev) => ({ ...prev, [sheetTaskId]: { choice, note: note.trim() } }));
    setSheetTaskId(null);
    setChoice(null);
    setNote("");
  }

  return (
    <section id="today" className="relative bg-canvas py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.35fr] lg:gap-16">
          {/* Copy */}
          <div>
            <SectionHeader
              align="left"
              eyebrow="Daily execution"
              title="Everyone knows exactly what they own."
              body="Developers open Today and see their work — with project context attached. No meetings. No digging through threads."
            />
            <div className="mt-8 space-y-4">
              {[
                "Work is already planned for the week — Today just shows what matters now.",
                "Every task carries its project context: why it exists, what the client expects.",
                "Updates take seconds — and leadership sees them instantly.",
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

          {/* Demo */}
          <div>
            <ProductFrame page="today" contentClassName="min-h-[420px]">
              <div className="space-y-4">
                {/* Day header */}
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[13.5px] font-semibold text-text">Tuesday, September 23</p>
                    <p className="text-[11.5px] text-text-muted">Hassan · 3 tasks today</p>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-[12px] font-medium text-text">
                      {updatedCount}/3 updated
                    </p>
                    <div className="mt-1.5 h-1.5 w-24 overflow-hidden rounded-full bg-surface-sunken">
                      <motion.div
                        className="h-full rounded-full bg-primary"
                        animate={{ width: `${(updatedCount / 3) * 100}%` }}
                        transition={motionSpring.soft}
                      />
                    </div>
                  </div>
                </div>

                {/* Task cards */}
                <div className="space-y-2.5">
                  {tasks.map((task) => {
                    const isUpdated = task.update || task.updated;
                    return (
                      <div
                        key={task.id}
                        className={cn(
                          "rounded-xl border bg-surface p-4 shadow-sm transition-colors duration-300",
                          isUpdated ? "border-border-subtle" : "border-warning/40",
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[10px] font-medium uppercase tracking-[0.12em] text-text-muted">
                              {task.project}
                            </p>
                            <p className="mt-1 text-[13.5px] font-semibold leading-snug text-text">
                              {task.title}
                            </p>
                            <div className="mt-2 flex items-center gap-1.5 text-[11.5px] text-text-muted">
                              <Calendar className="h-3 w-3" aria-hidden="true" />
                              {task.due}
                            </div>
                          </div>
                          <div className="flex flex-shrink-0 flex-col items-end gap-2">
                            <AnimatePresence mode="wait" initial={false}>
                              {isUpdated ? (
                                <motion.span
                                  key="updated"
                                  initial={reduce ? false : { opacity: 0, scale: 0.85 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  transition={motionSpring.snappy}
                                  className="inline-flex items-center gap-1 rounded-md border border-success-border bg-success-bg px-2 py-[3px] text-[10px] font-medium text-success"
                                >
                                  <Check className="h-3 w-3" aria-hidden="true" />
                                  {task.update
                                    ? CHOICE_LABEL[task.update.choice]
                                    : "Progress"}
                                </motion.span>
                              ) : (
                                <motion.span
                                  key="needs"
                                  exit={reduce ? undefined : { opacity: 0, scale: 0.85 }}
                                  className="inline-flex items-center gap-1 rounded-md border border-warning-border bg-warning-bg px-2 py-[3px] text-[10px] font-medium text-warning"
                                >
                                  <AlertCircle className="h-3 w-3" aria-hidden="true" />
                                  Needs update
                                </motion.span>
                              )}
                            </AnimatePresence>
                            {!isUpdated && (
                              <button
                                type="button"
                                onClick={() => setSheetTaskId(task.id)}
                                className="rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-[11.5px] font-medium text-text transition-all duration-150 hover:bg-surface-muted active:scale-[0.98]"
                              >
                                Update
                              </button>
                            )}
                          </div>
                        </div>
                        {(task.update?.note || task.note) && (
                          <motion.p
                            initial={reduce ? false : { opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ duration: motionDuration.fast }}
                            className="mt-2.5 rounded-lg bg-surface-muted px-3 py-2 text-[12px] leading-relaxed text-text-secondary"
                          >
                            “{task.update?.note ?? task.note}”
                          </motion.p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </ProductFrame>
            <p className="mt-4 text-center text-[13px] text-text-muted">
              Click <span className="font-medium text-text">Update</span> and pick Progress — the
              day gets accounted for.
            </p>
          </div>
        </div>
      </div>

      {/* Update sheet */}
      <AnimatePresence>
        {sheetTask && (
          <>
            <motion.button
              type="button"
              aria-label="Close update sheet"
              className="fixed inset-0 z-50 bg-text/25 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: motionDuration.fast }}
              onClick={() => {
                setSheetTaskId(null);
                setChoice(null);
                setNote("");
              }}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`Update ${sheetTask.title}`}
              className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md rounded-t-2xl border border-border bg-surface p-5 shadow-xl sm:bottom-auto sm:left-auto sm:right-[8%] sm:top-[14%] sm:rounded-2xl"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 32, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
              transition={motionSpring.soft}
            >
              <div className="mb-1 flex items-center justify-between">
                <p className="text-[14px] font-semibold text-text">Update task</p>
                <button
                  type="button"
                  onClick={() => {
                    setSheetTaskId(null);
                    setChoice(null);
                    setNote("");
                  }}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-muted hover:text-text"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mb-4 text-[12.5px] text-text-muted">{sheetTask.title}</p>

              <div className="space-y-1.5">
                {UPDATE_CHOICES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setChoice(c.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors",
                      choice === c.id
                        ? "border-primary/50 bg-primary-subtle"
                        : "border-border-subtle hover:bg-surface-muted",
                    )}
                  >
                    <div>
                      <p className="text-[13px] font-medium text-text">{c.label}</p>
                      <p className="text-[11px] text-text-muted">{c.hint}</p>
                    </div>
                    {choice === c.id && (
                      <Check className="h-4 w-4 flex-shrink-0 text-primary" aria-hidden="true" />
                    )}
                  </button>
                ))}
              </div>

              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What changed? (optional)"
                rows={2}
                className="mt-3 w-full resize-none rounded-lg border border-border bg-surface px-3 py-2.5 text-[13px] text-text placeholder:text-text-muted focus:border-primary focus:outline-none"
              />

              <button
                type="button"
                disabled={!choice}
                onClick={submitUpdate}
                className="mt-4 flex h-10 w-full items-center justify-center rounded-lg bg-primary text-[13.5px] font-medium text-primary-foreground shadow-sm transition-all duration-150 hover:bg-primary-hover active:scale-[0.98] disabled:opacity-40"
              >
                Save update
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </section>
  );
}
