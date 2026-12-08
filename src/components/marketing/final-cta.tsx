"use client";

import Link from "next/link";
import { Reveal } from "@/components/motion/reveal";
import { useAuthed } from "./lib/use-authed";

/**
 * Final CTA — the page’s closing beat. Dark, quiet, confident.
 */
export function FinalCta() {
  const isAuthed = useAuthed();
  const primaryHref = isAuthed ? "/today" : "/login";
  const primaryLabel = isAuthed ? "Open Kept" : "Get started";

  return (
    <section className="theme-dark relative overflow-hidden bg-canvas py-28 sm:py-36">
      <div className="theme-dark-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div
        className="pointer-events-none absolute left-1/2 top-0 h-64 w-[36rem] -translate-x-1/2 rounded-[100%] bg-primary/20 blur-3xl"
        aria-hidden="true"
      />

      <div className="relative mx-auto max-w-2xl px-5 text-center sm:px-8">
        <Reveal variant="fade">
          <p className="font-mono text-[11.5px] font-medium uppercase tracking-[0.18em] text-text-muted">
            <span className="mr-2.5 inline-block h-1.5 w-1.5 rounded-full bg-primary align-middle" aria-hidden="true" />
            Start today
          </p>
        </Reveal>
        <Reveal delay={0.08}>
          <h2 className="font-display mt-5 text-4xl text-text sm:text-5xl">
            Stop chasing updates.
            <br />
            Start running execution.
          </h2>
        </Reveal>
        <Reveal delay={0.16}>
          <p className="mx-auto mt-6 max-w-md text-balance text-[16px] leading-relaxed text-text-secondary">
            Give your team one place to understand the project, do the work,
            and account for what changed.
          </p>
        </Reveal>
        <Reveal delay={0.24}>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href={primaryHref}
              data-analytics="final_cta"
              className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary px-6 text-[15px] font-medium text-primary-foreground shadow-md transition-all duration-150 hover:bg-primary-hover hover:shadow-lg active:scale-[0.98] sm:w-auto"
            >
              {primaryLabel}
            </Link>
            <Link
              href="/login"
              data-analytics="sign_in_click"
              className="inline-flex h-11 w-full items-center justify-center rounded-lg border border-border-strong bg-surface px-6 text-[15px] font-medium text-text transition-all duration-150 hover:bg-surface-muted active:scale-[0.98] sm:w-auto"
            >
              Sign in
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
