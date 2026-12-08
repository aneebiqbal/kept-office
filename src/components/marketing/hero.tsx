"use client";

import Link from "next/link";
import { ArrowDown } from "lucide-react";
import { HeroProduct } from "./hero-product";
import { useAuthed } from "./lib/use-authed";

/**
 * Hero — the single most important composition on the page.
 * The entrance is a pure-CSS choreography (eyebrow → headline lines →
 * copy → CTAs → canvas) so the LCP paints before hydration and the
 * sequence survives with JavaScript disabled.
 */
export function Hero() {
  const isAuthed = useAuthed();
  const primaryHref = isAuthed ? "/today" : "/signup";
  const primaryLabel = isAuthed ? "Open Kept" : "Get started";

  return (
    <section className="hero-glow relative overflow-hidden pb-16 pt-32 sm:pt-40">
      <div className="dot-texture pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="relative mx-auto max-w-6xl px-5 sm:px-8">
        <div className="mx-auto max-w-3xl text-center">
          {/* Eyebrow */}
          <div className="hero-enter-eyebrow mb-6 flex items-center justify-center gap-2.5">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
            <p className="font-mono text-[11.5px] font-medium uppercase tracking-[0.18em] text-text-muted">
              Execution OS for software teams
            </p>
          </div>

          {/* Headline — line-by-line mask reveal */}
          <h1 className="font-display text-[40px] text-text sm:text-5xl lg:text-6xl">
            <span className="block overflow-hidden pb-1">
              <span className="hero-enter-line-1 block">Stop chasing your team</span>
            </span>
            <span className="block overflow-hidden pb-2">
              <span className="hero-enter-line-2 block">for updates.</span>
            </span>
          </h1>

          {/* Supporting copy */}
          <p className="hero-enter-sub mx-auto mt-6 max-w-xl text-balance text-[16px] leading-relaxed text-text-muted sm:text-lg">
            Kept connects project context, weekly work, and client commitments — so
            you always know what actually happened, without asking.
          </p>

          {/* CTAs */}
          <div className="hero-enter-cta mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href={primaryHref}
              data-analytics="hero_cta"
              className="inline-flex h-11 w-full items-center justify-center rounded-lg bg-primary px-6 text-[15px] font-medium text-primary-foreground shadow-md transition-all duration-150 hover:bg-primary-hover hover:shadow-lg active:scale-[0.98] sm:w-auto"
            >
              {primaryLabel}
            </Link>
            <a
              href="#how-it-works"
              data-analytics="how_it_works_click"
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-border-strong bg-surface px-6 text-[15px] font-medium text-text transition-all duration-150 hover:bg-surface-muted active:scale-[0.98] sm:w-auto"
            >
              See how it works
              <ArrowDown className="h-4 w-4 text-text-muted" aria-hidden="true" />
            </a>
          </div>

          {/* Microcopy */}
          <p className="hero-enter-note mt-5 text-[13px] text-text-muted">
            Built for software teams managing real client work.
          </p>
        </div>

        {/* Product canvas */}
        <HeroProduct />
      </div>
    </section>
  );
}
