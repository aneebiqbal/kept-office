"use client";

import { motion, useReducedMotion } from "motion/react";
import { FileArchive, CheckCircle2, ArrowRight, ArrowDown, BookOpen } from "lucide-react";
import { SectionHeader } from "./lib/section-header";
import { Reveal } from "@/components/motion/reveal";
import { motionEase, revealViewport } from "@/components/motion/motion-tokens";
import { KNOWLEDGE_CATEGORIES, KNOWLEDGE_ITEMS, WORK_ITEMS } from "./lib/marketing-data";

/**
 * Project knowledge import — "Drop in the handover. Keep the context."
 * A one-shot declarative pipeline: ZIP → progress → files → knowledge
 * categories → Project Brief. Variants propagate from a single in-view
 * trigger, so the sequence plays once, in order. Under reduced motion
 * everything renders in its final, complete state.
 */

const IMPORT_FILES = [
  "src/auth/session.ts",
  "docs/handover-notes.md",
  "src/invoicing/net60.ts",
  "src/components/Questionnaire.tsx",
  "README.md",
];

const itemHidden = { opacity: 0, y: 10 };
const itemVisible = { opacity: 1, y: 0 };

export function KnowledgeImport() {
  const reduce = useReducedMotion();

  // When reduced motion is on, children get no variants and render complete.
  const stageProps = (delay: number) =>
    reduce
      ? {}
      : {
          variants: {
            hidden: itemHidden,
            visible: { ...itemVisible, transition: { duration: 0.45, ease: motionEase.enter, delay } },
          },
        };

  return (
    <section id="product" className="relative bg-canvas py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeader
          eyebrow="Project knowledge"
          title="Drop in the handover. Keep the context."
          body="Import a ZIP — code, docs, decisions, PR history — and Kept organizes it into project knowledge your team can actually execute against."
        />

        {/* Import pipeline — one in-view trigger drives the whole sequence */}
        <motion.div
          className="relative mx-auto mt-16 max-w-2xl"
          initial="hidden"
          whileInView="visible"
          viewport={revealViewport}
          aria-label="Project import pipeline"
        >
          {/* Connector line */}
          <div
            className="absolute bottom-16 left-[27px] top-16 w-px bg-border-subtle sm:left-[31px]"
            aria-hidden="true"
          >
            <motion.div
              className="h-full w-full origin-top bg-primary/50"
              variants={
                reduce
                  ? undefined
                  : {
                      hidden: { scaleY: 0 },
                      visible: { scaleY: 1, transition: { duration: 3.2, ease: "linear", delay: 0.3 } },
                    }
              }
            />
          </div>

          {/* Stage 1 — ZIP */}
          <motion.div className="relative flex items-center gap-4" {...stageProps(0)}>
            <div className="relative z-10 flex h-14 w-14 flex-shrink-0 items-center justify-center rounded-xl border border-border bg-surface shadow-sm">
              <FileArchive className="h-5 w-5 text-primary" aria-hidden="true" />
            </div>
            <div className="flex-1 rounded-xl border border-border bg-surface px-4 py-3 shadow-sm">
              <div className="flex items-center justify-between gap-3">
                <p className="font-mono text-[13px] font-medium text-text">mythos-handover.zip</p>
                <p className="font-mono text-[11px] text-text-muted">48.2 MB</p>
              </div>
            </div>
          </motion.div>

          {/* Stage 2 — progress */}
          <motion.div className="relative ml-[60px] mt-5 sm:ml-[76px]" {...stageProps(0.45)}>
            <div className="rounded-xl border border-border bg-surface px-4 py-3.5 shadow-sm">
              <div className="mb-2 flex items-center justify-between">
                <p className="font-mono text-[11px] font-medium uppercase tracking-[0.1em] text-text-muted">
                  Importing
                </p>
                <p className="font-mono text-[11px] text-primary">214 PRs indexed</p>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-sunken">
                <motion.div
                  className="h-full rounded-full bg-primary"
                  variants={
                    reduce
                      ? undefined
                      : {
                          hidden: { width: "0%" },
                          visible: {
                            width: "100%",
                            transition: { duration: 1.5, ease: "easeInOut", delay: 0.6 },
                          },
                        }
                  }
                />
              </div>
            </div>
          </motion.div>

          {/* Stage 3 — files */}
          <div className="relative ml-[60px] mt-5 space-y-1.5 sm:ml-[76px]">
            {IMPORT_FILES.map((file, i) => (
              <motion.p
                key={file}
                className="font-mono text-[12px] text-text-muted"
                variants={
                  reduce
                    ? undefined
                    : {
                        hidden: { opacity: 0, x: -6 },
                        visible: {
                          opacity: 1,
                          x: 0,
                          transition: { duration: 0.3, ease: motionEase.enter, delay: 0.75 + i * 0.22 },
                        },
                      }
                }
              >
                {file}
              </motion.p>
            ))}
          </div>

          {/* Stage 4 — knowledge categories */}
          <div className="relative mt-7 grid gap-2.5 pl-[60px] sm:grid-cols-2 sm:pl-[76px]">
            {KNOWLEDGE_CATEGORIES.map((cat, i) => (
              <motion.div
                key={cat.id}
                className="flex min-w-0 items-start gap-3 rounded-xl border border-border bg-surface px-4 py-3 shadow-sm"
                variants={
                  reduce
                    ? undefined
                    : {
                        hidden: { opacity: 0, y: 12, scale: 0.98 },
                        visible: {
                          opacity: 1,
                          y: 0,
                          scale: 1,
                          transition: { duration: 0.45, ease: motionEase.enter, delay: 2.1 + i * 0.12 },
                        },
                      }
                }
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-success" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-text">{cat.label}</p>
                  <p className="mt-0.5 truncate text-[11.5px] text-text-muted">{cat.detail}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Stage 5 — Project Brief */}
          <motion.div className="relative mt-6 pl-[60px] sm:pl-[76px]" {...stageProps(3.1)}>
            <div className="overflow-hidden rounded-xl border border-border bg-surface shadow-md">
              <div className="flex items-center justify-between border-b border-border-subtle px-4 py-3">
                <div className="flex items-center gap-2.5">
                  <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
                  <p className="text-[13px] font-semibold text-text">Project Brief · Mythos</p>
                </div>
                <span className="rounded-md border border-success-border bg-success-bg px-2 py-[3px] text-[10px] font-medium text-success">
                  Ready
                </span>
              </div>
              <div className="px-4 py-3">
                <p className="text-[12.5px] leading-relaxed text-text-secondary">
                  Next.js app with Supabase auth, Stripe invoicing (Net 60 agreed March),
                  214 merged PRs. Last deployment verified 6 weeks ago.
                </p>
              </div>
            </div>
          </motion.div>
        </motion.div>

        {/* Key differentiator line */}
        <Reveal delay={0.1} className="mx-auto mt-14 max-w-2xl">
          <p className="text-center text-[17px] font-medium text-text">
            Kept imports knowledge.{" "}
            <span className="text-primary">You decide what becomes work.</span>
          </p>
        </Reveal>

        <KnowledgeVsWork />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */

function KnowledgeVsWork() {
  return (
    <div className="mx-auto mt-24 max-w-5xl">
      <Reveal>
        <h3 className="text-center font-display text-2xl text-text sm:text-3xl">
          Context isn’t a to-do list.
        </h3>
      </Reveal>

      <div className="relative mt-10 grid gap-6 lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-4">
        {/* Knowledge */}
        <Reveal variant="mask">
          <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
            <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-text-muted">
              Knowledge
            </p>
            <ul className="mt-4 space-y-2.5">
              {KNOWLEDGE_ITEMS.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2.5 text-[13.5px] text-text-secondary"
                >
                  <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-info" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </Reveal>

        {/* Admin decides */}
        <Reveal delay={0.15} className="flex justify-center">
          <div className="flex flex-col items-center gap-2 py-1 lg:py-0">
            <span className="rounded-full border border-primary/30 bg-primary-subtle px-4 py-1.5 text-[12px] font-semibold text-primary">
              Admin decides
            </span>
            <ArrowDown className="h-4 w-4 text-text-muted lg:hidden" aria-hidden="true" />
            <ArrowRight className="hidden h-4 w-4 text-text-muted lg:block" aria-hidden="true" />
          </div>
        </Reveal>

        {/* Work */}
        <Reveal delay={0.1} variant="mask">
          <div className="rounded-xl border border-primary/25 bg-surface p-5 shadow-md">
            <p className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-primary">
              Work
            </p>
            <ul className="mt-4 space-y-2.5">
              {WORK_ITEMS.map((item) => (
                <li
                  key={item}
                  className="flex items-center gap-2.5 text-[13.5px] font-medium text-text"
                >
                  <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-primary" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </div>

      <Reveal delay={0.2}>
        <p className="mx-auto mt-10 max-w-md text-center text-[14.5px] leading-relaxed text-text-muted">
          Knowledge informs execution — it never becomes someone’s task automatically.
          A human turns context into owned work.
        </p>
      </Reveal>
    </div>
  );
}
