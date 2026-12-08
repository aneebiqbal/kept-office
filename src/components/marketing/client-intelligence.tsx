"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { TargetAndTransition, Variants } from "motion/react";
import {
  MessageSquare,
  Check,
  AlertTriangle,
  Link2,
  CalendarClock,
  Sparkles,
} from "lucide-react";
import { SectionHeader } from "./lib/section-header";
import { Reveal } from "@/components/motion/reveal";
import { motionEase, revealViewport } from "@/components/motion/motion-tokens";
import { cn } from "@/lib/utils";
import {
  CLIENT_MESSAGE,
  CONTEXT_CARDS,
  CLAIM_CHECKS,
  CLIENT_TASK_MESSAGE,
  CLIENT_COMMITMENT_REPLY,
} from "./lib/marketing-data";

/**
 * Client Intelligence — signature moment 02.
 * Message → context retrieval → grounded reply → claim safety,
 * then conversation→task linking and commitment detection.
 *
 * AI is visualized as disciplined retrieval: context assembles,
 * references connect, claims get checked. No orbs, no sparkles-dust.
 * Dark section — the page’s dramatic center.
 */

const TONE_STYLES = {
  info: "border-info-border bg-info-bg text-info",
  success: "border-success-border bg-success-bg text-success",
  warning: "border-warning-border bg-warning-bg text-warning",
} as const;

export function ClientIntelligence() {
  const reduce = useReducedMotion();

  // Declarative staged sequence via variants + delays.
  const v = (
    hidden: TargetAndTransition,
    visible: TargetAndTransition,
    delay: number,
    duration = 0.5,
  ): { variants?: Variants } =>
    reduce
      ? {}
      : {
          variants: {
            hidden,
            visible: { ...visible, transition: { duration, ease: motionEase.enter, delay } },
          },
        };

  return (
    <section className="theme-dark relative overflow-hidden bg-canvas py-24 sm:py-32">
      <div className="theme-dark-grid pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeader
          dark
          eyebrow="Client intelligence"
          title="Reply with the whole project in context."
          body="When a client asks, Kept assembles the relevant decisions, work, and evidence — then drafts a reply you can stand behind."
        />

        {/* Main flow: message → context → reply */}
        <motion.div
          className="mx-auto mt-16 grid max-w-5xl items-start gap-6 lg:grid-cols-[1fr_1.1fr_1.2fr] lg:gap-5"
          initial="hidden"
          whileInView="visible"
          viewport={revealViewport}
        >
          {/* 1 — Client message */}
          <motion.div {...v({ opacity: 0, x: -16 }, { opacity: 1, x: 0 }, 0.1)}>
            <p className="mb-3 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-text-muted">
              Client asks
            </p>
            <div className="rounded-2xl rounded-tl-md border border-border bg-surface p-4 shadow-md">
              <div className="mb-2.5 flex items-center gap-2">
                <div className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-muted text-[9px] font-semibold text-text-secondary">
                  DM
                </div>
                <p className="text-[12px] font-medium text-text">Dana · Mythos client</p>
              </div>
              <p className="text-[14px] leading-relaxed text-text">{CLIENT_MESSAGE}</p>
              <p className="mt-2.5 font-mono text-[10.5px] text-text-muted">Slack · 9:42 AM</p>
            </div>
          </motion.div>

          {/* 2 — Context retrieval */}
          <div>
            <motion.p
              className="mb-3 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-text-muted"
              {...v({ opacity: 0 }, { opacity: 1 }, 0.55, 0.3)}
            >
              Kept retrieves context
            </motion.p>
            <div className="space-y-2.5">
              {CONTEXT_CARDS.map((card, i) => (
                <motion.div
                  key={card.id}
                  className="rounded-xl border border-border bg-surface p-3.5 shadow-sm"
                  {...v(
                    { opacity: 0, y: 14, scale: 0.98 },
                    { opacity: 1, y: 0, scale: 1 },
                    0.75 + i * 0.35,
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-text-muted">
                      {card.kind}
                    </p>
                    <span
                      className={cn(
                        "flex h-4 w-4 items-center justify-center rounded-full border",
                        TONE_STYLES[card.tone],
                      )}
                    >
                      <Check className="h-2.5 w-2.5" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-1.5 text-[13px] font-medium text-text">{card.text}</p>
                </motion.div>
              ))}
            </div>
          </div>

          {/* 3 — Grounded reply */}
          <div>
            <motion.p
              className="mb-3 flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-text-muted"
              {...v({ opacity: 0 }, { opacity: 1 }, 2.0, 0.3)}
            >
              <Sparkles className="h-3 w-3 text-primary" aria-hidden="true" />
              Kept drafts · grounded
            </motion.p>
            <motion.div
              className="overflow-hidden rounded-2xl rounded-tl-md border border-primary/30 bg-surface shadow-md"
              {...v({ opacity: 0, y: 16 }, { opacity: 1, y: 0 }, 2.1)}
            >
              <div className="border-b border-border-subtle bg-primary-subtle/40 px-4 py-2.5">
                <p className="text-[11px] font-medium text-primary">Draft reply</p>
              </div>
              <div className="p-4">
                <p className="text-[14px] leading-[1.7] text-text">
                  <span className="decoration-success/60 decoration-2 underline underline-offset-4">
                    The Net 60 option was included in the invoice work.
                  </span>{" "}
                  <span className="decoration-warning/70 decoration-2 underline underline-offset-4">
                    I’ll check the current deployed version as well before I confirm it’s live.
                  </span>
                </p>

                {/* Claim safety */}
                <div className="mt-4 space-y-2 border-t border-border-subtle pt-3.5">
                  {CLAIM_CHECKS.map((claim, i) => (
                    <motion.div
                      key={claim.id}
                      className="flex items-center gap-2.5"
                      {...v(
                        { opacity: 0, scale: 0.85 },
                        { opacity: 1, scale: 1 },
                        2.9 + i * 0.25,
                        0.35,
                      )}
                    >
                      <span
                        className={cn(
                          "flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-md border",
                          claim.ok ? TONE_STYLES.success : TONE_STYLES.warning,
                        )}
                      >
                        {claim.ok ? (
                          <Check className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        )}
                      </span>
                      <div>
                        <p
                          className={cn(
                            "text-[12px] font-semibold",
                            claim.ok ? "text-success" : "text-warning",
                          )}
                        >
                          {claim.label}
                        </p>
                        <p className="text-[10.5px] text-text-muted">{claim.detail}</p>
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>
            </motion.div>
          </div>
        </motion.div>

        <Reveal delay={0.2}>
          <p className="mx-auto mt-10 max-w-xl text-center text-[14.5px] leading-relaxed text-text-muted">
            Every claim in a Kept reply is checked against project evidence — so you
            never promise something that didn’t happen.
          </p>
        </Reveal>

        {/* Conversation → work */}
        <div className="mx-auto mt-20 grid max-w-4xl gap-6 md:grid-cols-2">
          <TaskLinkingCard />
          <CommitmentCard />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */

function TaskLinkingCard() {
  const [attached, setAttached] = useState(false);

  return (
    <Reveal variant="mask">
      <div className="h-full rounded-2xl border border-border bg-surface p-5 shadow-md">
        <p className="mb-4 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-text-muted">
          Conversations become work
        </p>

        <div className="rounded-xl border border-border-subtle bg-surface-muted/60 p-3.5">
          <div className="mb-1.5 flex items-center gap-2">
            <MessageSquare className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
            <p className="text-[11px] font-medium text-text-muted">Dana · Slack</p>
          </div>
          <p className="text-[13.5px] leading-snug text-text">{CLIENT_TASK_MESSAGE}</p>
        </div>

        <div className="mt-4 flex items-start gap-2.5">
          <Link2 className="mt-1 h-4 w-4 flex-shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-text-muted">Related task found</p>
            <div
              className={cn(
                "mt-1.5 rounded-xl border px-3.5 py-3 transition-colors duration-300",
                attached ? "border-primary/40 bg-primary-subtle" : "border-border bg-surface",
              )}
            >
              <p className="text-[13px] font-semibold text-text">
                Complete authentication module
              </p>
              <p className="mt-0.5 text-[11px] text-text-muted">
                Mythos · Hassan · due today
                {attached && <span className="text-primary"> · linked to message</span>}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setAttached(true)}
            disabled={attached}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-medium transition-all duration-150 active:scale-[0.98]",
              attached
                ? "border border-success-border bg-success-bg text-success"
                : "bg-primary text-primary-foreground shadow-sm hover:bg-primary-hover",
            )}
          >
            {attached ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Attached
              </>
            ) : (
              "Attach"
            )}
          </button>
          <button
            type="button"
            className="inline-flex h-9 items-center rounded-lg border border-border-strong px-3.5 text-[12.5px] font-medium text-text transition-colors duration-150 hover:bg-surface-muted"
          >
            Create separate task
          </button>
        </div>

        <p className="mt-4 text-[12.5px] leading-relaxed text-text-muted">
          Client messages connect to existing work — without creating task noise.
        </p>
      </div>
    </Reveal>
  );
}

/* ------------------------------------------------------------------ */

function CommitmentCard() {
  const [confirmed, setConfirmed] = useState(false);

  return (
    <Reveal variant="mask" delay={0.1}>
      <div className="h-full rounded-2xl border border-border bg-surface p-5 shadow-md">
        <p className="mb-4 font-mono text-[10.5px] font-semibold uppercase tracking-[0.16em] text-text-muted">
          Promises get kept
        </p>

        <div className="rounded-xl border border-border-subtle bg-surface-muted/60 p-3.5">
          <div className="mb-1.5 flex items-center gap-2">
            <MessageSquare className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
            <p className="text-[11px] font-medium text-text-muted">You · replying to Dana</p>
          </div>
          <p className="text-[13.5px] leading-snug text-text">{CLIENT_COMMITMENT_REPLY}</p>
        </div>

        <div className="mt-4 flex items-start gap-2.5">
          <CalendarClock className="mt-1 h-4 w-4 flex-shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium text-text-muted">Commitment detected</p>
            <div
              className={cn(
                "mt-1.5 rounded-xl border px-3.5 py-3 transition-colors duration-300",
                confirmed ? "border-success/40 bg-success-bg" : "border-warning/40 bg-warning-bg",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-semibold text-text">Send updated build</p>
                <span
                  className={cn(
                    "rounded-md border px-2 py-[2px] font-mono text-[10px] font-medium",
                    confirmed
                      ? "border-success-border bg-surface text-success"
                      : "border-warning-border bg-surface text-warning",
                  )}
                >
                  Friday
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-text-muted">Mythos · owned by Hassan</p>
            </div>
          </div>
        </div>

        <div className="mt-4">
          <button
            type="button"
            onClick={() => setConfirmed(true)}
            disabled={confirmed}
            className={cn(
              "inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[12.5px] font-medium transition-all duration-150 active:scale-[0.98]",
              confirmed
                ? "border border-success-border bg-success-bg text-success"
                : "bg-primary text-primary-foreground shadow-sm hover:bg-primary-hover",
            )}
          >
            {confirmed ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Confirmed & tracked
              </>
            ) : (
              "Confirm commitment"
            )}
          </button>
        </div>

        <p className="mt-4 text-[12.5px] leading-relaxed text-text-muted">
          Client promises stop disappearing into chat. Kept tracks them until they’re met.
        </p>
      </div>
    </Reveal>
  );
}
