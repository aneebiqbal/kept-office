"use client";

import { useEffect, useRef } from "react";
import { MessageSquare, GitPullRequest, Clock, FileText, ArrowDown } from "lucide-react";
import { SectionHeader } from "./lib/section-header";
import { Reveal } from "@/components/motion/reveal";
import { SCATTERED_FRAGMENTS } from "./lib/marketing-data";
import { getLenisInstance } from "./lib/lenis-instance";

/**
 * Signature moment 01 — "Scattered → Kept".
 * A pinned, scrubbed GSAP sequence: chat messages, PRs, status updates,
 * and stale notes converge into one coherent Kept project.
 *
 * Progressive enhancement: the DOM renders the final (converged) state.
 * GSAP is imported on demand — only on pointer-capable desktops without
 * reduced-motion, and only as the section approaches the viewport — so
 * mobile visitors never download it. If it never loads, the section
 * still tells its story statically.
 */

// Scattered offsets as a fraction of stage width/height.
const SCATTER: Record<string, { x: number; y: number; r: number }> = {
  client: { x: -0.3, y: -0.22, r: -7 },
  pr: { x: 0.3, y: -0.24, r: 6 },
  status: { x: -0.28, y: 0.24, r: 5 },
  notes: { x: 0.29, y: 0.26, r: -6 },
};

const FRAGMENT_ICONS: Record<string, typeof MessageSquare> = {
  message: MessageSquare,
  git: GitPullRequest,
  status: Clock,
  notes: FileText,
};

const KEPT_ROWS = [
  { text: "“Can this be live Friday?”", tag: "Commitment · Friday", tone: "warning" },
  { text: "PR #214 · Add OTP flow", tag: "Evidence · merged", tone: "success" },
  { text: "Auth module — in progress", tag: "Hassan · due today", tone: "info" },
  { text: "Handover context", tag: "Imported knowledge", tone: "neutral" },
] as const;

function KeptProjectCard({ className }: { className?: string }) {
  return (
    <div
      className={`overflow-hidden rounded-xl border border-border bg-surface shadow-xl ${className ?? ""}`}
    >
      <div className="flex items-center justify-between border-b border-border-subtle px-5 py-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary">
            <span className="text-[9px] font-bold text-primary-foreground">K</span>
          </div>
          <div>
            <p className="text-[13px] font-semibold text-text">Mythos</p>
            <p className="text-[10.5px] text-text-muted">Kept project</p>
          </div>
        </div>
        <span className="rounded-md border border-info-border bg-info-bg px-2 py-[3px] text-[10px] font-medium text-info">
          Active
        </span>
      </div>
      <div className="space-y-2 p-4">
        {KEPT_ROWS.map((row) => (
          <div
            key={row.text}
            className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface px-3.5 py-2.5"
          >
            <p className="min-w-0 truncate text-[12.5px] font-medium text-text">{row.text}</p>
            <span
              className={`flex-shrink-0 rounded-md border px-2 py-[3px] text-[10px] font-medium ${
                row.tone === "warning"
                  ? "border-warning-border bg-warning-bg text-warning"
                  : row.tone === "success"
                    ? "border-success-border bg-success-bg text-success"
                    : row.tone === "info"
                      ? "border-info-border bg-info-bg text-info"
                      : "border-border-subtle bg-surface-muted text-text-secondary"
              }`}
            >
              {row.tag}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function FragmentCard({
  fragment,
  className,
  style,
  scatterAttr,
}: {
  fragment: (typeof SCATTERED_FRAGMENTS)[number];
  className?: string;
  style?: React.CSSProperties;
  scatterAttr?: boolean;
}) {
  const Icon = FRAGMENT_ICONS[fragment.icon];
  return (
    <div
      {...(scatterAttr ? { "data-fragment": fragment.id } : {})}
      className={className}
      style={style}
    >
      <div className="flex items-center justify-between">
        <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-text-muted">
          {fragment.source}
        </p>
        <Icon className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
      </div>
      <p className="mt-2.5 text-[13.5px] font-medium leading-snug text-text">
        {fragment.lines[0]}
      </p>
      <p className="text-[13px] leading-snug text-text-secondary">{fragment.lines[1]}</p>
      <p className="mt-2 text-[11px] text-text-muted">{fragment.meta}</p>
    </div>
  );
}

export function ProblemSequence() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const keptRef = useRef<HTMLDivElement>(null);
  const msgRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const section = sectionRef.current;
    const stage = stageRef.current;
    const kept = keptRef.current;
    const msg = msgRef.current;
    if (!section || !stage || !kept || !msg) return;

    let cancelled = false;
    let cleanup: (() => void) | undefined;

    // GSAP is only worth loading on capable desktops that will actually
    // see the pinned sequence.
    const capable = window.matchMedia(
      "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
    );

    const setup = async () => {
      const [{ default: gsap }, { ScrollTrigger }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
      ]);
      if (cancelled) return;

      gsap.registerPlugin(ScrollTrigger);

      const mm = gsap.matchMedia();

      mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
        const fragments = gsap.utils.toArray<HTMLElement>("[data-fragment]", stage);
        const w = stage.offsetWidth;
        const h = stage.offsetHeight;

        // Scatter the fragments from their natural centered position.
        fragments.forEach((el) => {
          const conf = SCATTER[el.dataset.fragment!];
          if (!conf) return;
          gsap.set(el, {
            x: conf.x * w,
            y: conf.y * h,
            rotate: conf.r,
            opacity: 1,
          });
        });
        gsap.set(kept, { opacity: 0, y: 36, scale: 0.94 });
        gsap.set(msg, { opacity: 0, y: 12 });

        const tl = gsap.timeline({
          defaults: { ease: "none" },
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: "+=170%",
            pin: true,
            scrub: 0.6,
            anticipatePin: 1,
          },
        });

        tl.to(fragments, {
          x: 0,
          y: 0,
          rotate: 0,
          scale: 0.88,
          stagger: 0.05,
          duration: 0.5,
        })
          .to(fragments, { opacity: 0, scale: 0.78, stagger: 0.025, duration: 0.16 })
          .to(kept, { opacity: 1, y: 0, scale: 1, duration: 0.3 }, "-=0.1")
          .to(msg, { opacity: 1, y: 0, duration: 0.2 }, "-=0.06");

        return () => {
          tl.scrollTrigger?.kill();
          tl.kill();
          gsap.set([kept, msg], { clearProps: "all" });
          fragments.forEach((el) => gsap.set(el, { clearProps: "all" }));
        };
      });

      // Keep ScrollTrigger perfectly in sync with Lenis smooth scrolling.
      const lenis = getLenisInstance();
      const onLenisScroll = () => ScrollTrigger.update();
      lenis?.on("scroll", onLenisScroll);

      cleanup = () => {
        lenis?.off("scroll", onLenisScroll);
        mm.revert();
      };
    };

    // Load GSAP as the section approaches the viewport — never on mobile.
    if (capable.matches) {
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            io.disconnect();
            void setup();
          }
        },
        { rootMargin: "1000px 0px 1000px 0px" },
      );
      io.observe(section);
      return () => {
        cancelled = true;
        io.disconnect();
        cleanup?.();
      };
    }
  }, []);

  return (
    <section id="how-it-works" ref={sectionRef} className="relative bg-canvas">
      {/* Desktop pinned stage */}
      <div className="relative hidden min-h-screen flex-col items-center justify-center overflow-hidden px-8 py-24 lg:flex">
        <SectionHeader
          eyebrow="The problem"
          title="Your project status is scattered everywhere."
          body="The answer exists — buried in chat threads, pull requests, and stale notes. Reconstructing it is your second job."
        />

        <div ref={stageRef} className="relative mt-14 h-[300px] w-full max-w-3xl">
          {/* Fragments — natural position: stacked center. GSAP scatters them. */}
          <div className="absolute inset-0 grid place-items-center">
            {SCATTERED_FRAGMENTS.map((f) => (
              <FragmentCard
                key={f.id}
                fragment={f}
                scatterAttr
                className="w-[300px] rounded-xl border border-border bg-surface p-4 opacity-0 shadow-lg"
              />
            ))}
          </div>

          {/* The converged Kept project */}
          <div className="absolute inset-0 grid place-items-center">
            <div ref={keptRef} className="w-[440px]">
              <KeptProjectCard />
            </div>
          </div>
        </div>

        <p
          ref={msgRef}
          className="mt-12 text-center text-[16px] font-medium text-text-secondary"
        >
          Kept turns scattered context into execution.
        </p>
      </div>

      {/* Mobile / reduced-motion: static sequence */}
      <div className="px-5 py-24 sm:px-8 lg:hidden">
        <SectionHeader
          eyebrow="The problem"
          title="Your project status is scattered everywhere."
          body="The answer exists — buried in chat threads, pull requests, and stale notes. Reconstructing it is your second job."
        />

        <div className="mx-auto mt-12 max-w-sm space-y-3">
          {SCATTERED_FRAGMENTS.map((f, i) => (
            <Reveal key={f.id} delay={i * 0.08}>
              <FragmentCard
                fragment={f}
                className="rounded-xl border border-border bg-surface p-4 shadow-sm"
                style={{ transform: `rotate(${[-1.5, 1.2, -1, 1.5][i % 4]}deg)` }}
              />
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.1} className="mx-auto mt-8 max-w-sm">
          <div className="flex justify-center">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border border-border bg-surface text-text-muted shadow-sm">
              <ArrowDown className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
        </Reveal>

        <Reveal delay={0.15} className="mx-auto mt-8 max-w-sm">
          <KeptProjectCard className="shadow-lg" />
          <p className="mt-6 text-center text-[15px] font-medium text-text-secondary">
            Kept turns scattered context into execution.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
