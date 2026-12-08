"use client";

import { useEffect, useRef, useState } from "react";
import {
  motion,
  AnimatePresence,
  useInView,
  useReducedMotion,
} from "motion/react";
import { Plus, X, Check } from "lucide-react";
import { ProductFrame } from "@/components/motion/product-frame";
import { SectionHeader } from "./lib/section-header";
import { motionSpring, motionDuration } from "@/components/motion/motion-tokens";
import { cn } from "@/lib/utils";
import {
  DEMO_TEAM,
  WEEKLY_INITIAL_TASKS,
  ASSIGNABLE_TASKS,
  avatarTone,
  type DemoTask,
  type DemoPersonId,
} from "./lib/marketing-data";

/**
 * Weekly planning — "Plan the week in minutes."
 * Scroll-triggered layout animation: task cards fly from the pool into
 * each owner's column. Then a marketing-only interactive sheet lets the
 * visitor assign remaining work themselves. No API calls — demo state
 * is fully isolated inside this component.
 */

type Assignments = Record<string, DemoPersonId>;

const INITIAL_ASSIGNED: Assignments = {
  "t-auth": "hassan",
  "t-qa": "mazar",
  "t-relay": "suhaib",
};

export function WeeklyPlanDemo() {
  const frameRef = useRef<HTMLDivElement>(null);
  const inView = useInView(frameRef, { once: true, margin: "-140px" });
  const reduce = useReducedMotion();

  // SSR renders the final (assigned) state; on mount we reset to the pool
  // so the in-view trigger can play the assignment animation.
  const [assignments, setAssignments] = useState<Assignments>(INITIAL_ASSIGNED);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetTask, setSheetTask] = useState<string | null>(null);
  const [sheetPerson, setSheetPerson] = useState<DemoPersonId | null>(null);
  const [autoPlayed, setAutoPlayed] = useState(false);

  useEffect(() => {
    if (reduce) return;
    setAssignments({});
  }, [reduce]);

  useEffect(() => {
    if (!inView || autoPlayed || reduce) return;
    setAutoPlayed(true);
    const timers = Object.entries(INITIAL_ASSIGNED).map(([taskId, personId], i) =>
      setTimeout(() => setAssignments((prev) => ({ ...prev, [taskId]: personId })), 450 + i * 320),
    );
    return () => timers.forEach(clearTimeout);
  }, [inView, autoPlayed, reduce]);

  const allTasks: DemoTask[] = [...WEEKLY_INITIAL_TASKS, ...ASSIGNABLE_TASKS.map((t) => ({ ...t, assignee: null }))];
  const poolTasks = allTasks.filter((t) => !assignments[t.id]);
  const assignedTo = (personId: DemoPersonId) =>
    allTasks.filter((t) => assignments[t.id] === personId);

  function handleAssign() {
    if (!sheetTask || !sheetPerson) return;
    setAssignments((prev) => ({ ...prev, [sheetTask]: sheetPerson }));
    setSheetOpen(false);
    setSheetTask(null);
    setSheetPerson(null);
  }

  return (
    <section id="planning" className="relative bg-canvas py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeader
          eyebrow="Weekly planning"
          title="Plan the week in minutes."
          body="Turn context into ownership. Every task has a person, a project, and a reason to exist — before the week starts."
        />

        <div ref={frameRef} className="relative mx-auto mt-14 max-w-4xl">
          <ProductFrame page="weekly-plan" contentClassName="min-h-[440px]">
            <div className="space-y-4">
              {/* Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[13.5px] font-semibold text-text">Week of September 22</p>
                  <p className="text-[11.5px] text-text-muted">
                    {Object.keys(assignments).length} of {allTasks.length} tasks owned
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSheetOpen(true)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 text-[12.5px] font-medium text-primary-foreground shadow-sm transition-all duration-150 hover:bg-primary-hover active:scale-[0.98]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Assign task
                </button>
              </div>

              {/* Pool */}
              <div className="rounded-xl border border-dashed border-border-strong bg-surface-muted/50 p-3">
                <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">
                  Unassigned · {poolTasks.length}
                </p>
                <div className="flex flex-wrap gap-2">
                  {poolTasks.map((task) => (
                    <motion.button
                      key={task.id}
                      type="button"
                      layoutId={`task-${task.id}`}
                      onClick={() => {
                        setSheetTask(task.id);
                        setSheetOpen(true);
                      }}
                      className="rounded-lg border border-border bg-surface px-3 py-2 text-left shadow-sm transition-colors hover:border-border-strong"
                      transition={motionSpring.soft}
                    >
                      <p className="text-[12px] font-medium text-text">{task.title}</p>
                      <p className="text-[10.5px] text-text-muted">
                        {task.project} · {task.due}
                      </p>
                    </motion.button>
                  ))}
                  {poolTasks.length === 0 && (
                    <p className="py-1.5 text-[12px] text-text-muted">
                      Everything has an owner. That’s the point.
                    </p>
                  )}
                </div>
              </div>

              {/* Columns */}
              <div className="grid gap-3 sm:grid-cols-3">
                {DEMO_TEAM.slice(0, 3).map((person) => (
                  <div
                    key={person.id}
                    className="rounded-xl border border-border-subtle bg-surface p-3"
                  >
                    <div className="mb-2.5 flex items-center gap-2">
                      <div
                        className={cn(
                          "flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-semibold",
                          avatarTone(person.id),
                        )}
                      >
                        {person.initials}
                      </div>
                      <p className="text-[12.5px] font-semibold text-text">{person.name}</p>
                      <span className="ml-auto text-[10.5px] text-text-muted">
                        {assignedTo(person.id).length}
                      </span>
                    </div>
                    <div className="space-y-2">
                      {assignedTo(person.id).map((task) => (
                        <motion.div
                          key={task.id}
                          layoutId={`task-${task.id}`}
                          className="rounded-lg border border-border-subtle bg-surface px-3 py-2.5 shadow-sm"
                          transition={motionSpring.soft}
                        >
                          <p className="text-[12px] font-medium leading-snug text-text">
                            {task.title}
                          </p>
                          <p className="mt-1 text-[10.5px] text-text-muted">
                            {task.project} · {task.due}
                          </p>
                        </motion.div>
                      ))}
                      {assignedTo(person.id).length === 0 && (
                        <div className="rounded-lg border border-dashed border-border px-3 py-3 text-center text-[11px] text-text-muted">
                          No work yet
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </ProductFrame>

          <p className="mt-5 text-center text-[13px] text-text-muted">
            Try it — assign a task from the pool. This demo stays on this page.
          </p>
        </div>
      </div>

      {/* Assign sheet (marketing-only) */}
      <AnimatePresence>
        {sheetOpen && (
          <>
            <motion.button
              type="button"
              aria-label="Close assign sheet"
              className="fixed inset-0 z-50 bg-text/25 backdrop-blur-[2px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: motionDuration.fast }}
              onClick={() => setSheetOpen(false)}
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Assign task"
              className="fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-md rounded-t-2xl border border-border bg-surface p-5 shadow-xl sm:bottom-auto sm:left-auto sm:right-[8%] sm:top-[12%] sm:rounded-2xl"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 32, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98 }}
              transition={motionSpring.soft}
            >
              <div className="mb-4 flex items-center justify-between">
                <p className="text-[14px] font-semibold text-text">Assign work</p>
                <button
                  type="button"
                  onClick={() => setSheetOpen(false)}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-text-muted transition-colors hover:bg-surface-muted hover:text-text"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">
                Task
              </p>
              <div className="mb-4 max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {poolTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => setSheetTask(task.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors",
                      sheetTask === task.id
                        ? "border-primary/50 bg-primary-subtle"
                        : "border-border-subtle hover:bg-surface-muted",
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-medium text-text">{task.title}</p>
                      <p className="text-[10.5px] text-text-muted">{task.project}</p>
                    </div>
                    {sheetTask === task.id && (
                      <Check className="h-4 w-4 flex-shrink-0 text-primary" aria-hidden="true" />
                    )}
                  </button>
                ))}
                {poolTasks.length === 0 && (
                  <p className="rounded-lg bg-surface-muted px-3 py-2.5 text-[12px] text-text-muted">
                    No unassigned tasks left.
                  </p>
                )}
              </div>

              <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-text-muted">
                Owner
              </p>
              <div className="mb-5 grid grid-cols-2 gap-1.5">
                {DEMO_TEAM.slice(0, 3).map((person) => (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => setSheetPerson(person.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-3 py-2.5 transition-colors",
                      sheetPerson === person.id
                        ? "border-primary/50 bg-primary-subtle"
                        : "border-border-subtle hover:bg-surface-muted",
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-semibold",
                        avatarTone(person.id),
                      )}
                    >
                      {person.initials}
                    </div>
                    <span className="text-[12.5px] font-medium text-text">{person.name}</span>
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={!sheetTask || !sheetPerson}
                onClick={handleAssign}
                className="flex h-10 w-full items-center justify-center rounded-lg bg-primary text-[13.5px] font-medium text-primary-foreground shadow-sm transition-all duration-150 hover:bg-primary-hover active:scale-[0.98] disabled:opacity-40"
              >
                Assign
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </section>
  );
}
