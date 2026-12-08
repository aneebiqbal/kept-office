"use client";

import { useRef } from "react";
import {
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useReducedMotion,
} from "motion/react";
import { CheckCircle2, AlertCircle, CalendarClock, GitPullRequest } from "lucide-react";
import { ProductFrame } from "@/components/motion/product-frame";
import { motionDuration, motionEase } from "@/components/motion/motion-tokens";
import { cn } from "@/lib/utils";

/**
 * The hero product canvas: a believable Kept Admin Overview,
 * surrounded by floating context cards that drift into relationship
 * with the UI. Pointer-reactive depth is subtle (≤1.5° rotation,
 * 2–5px card drift) and disabled on touch + reduced motion.
 */

const SPRING = { stiffness: 60, damping: 18, mass: 0.6 } as const;

export function HeroProduct() {
  const containerRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  const px = useMotionValue(0);
  const py = useMotionValue(0);
  const sx = useSpring(px, SPRING);
  const sy = useSpring(py, SPRING);

  // Frame: max ~1.2° of rotation.
  const rotateX = useTransform(sy, [-1, 1], [1.2, -1.2]);
  const rotateY = useTransform(sx, [-1, 1], [-1.2, 1.2]);

  // Soft highlight follows the pointer.
  const glowX = useTransform(sx, [-1, 1], ["30%", "70%"]);
  const glowY = useTransform(sy, [-1, 1], ["20%", "80%"]);
  const glowBackground = useTransform(
    [glowX, glowY],
    ([x, y]) => `radial-gradient(28rem 18rem at ${x} ${y}, hsl(214 80% 55% / 0.05), transparent 70%)`,
  );

  function onPointerMove(e: React.PointerEvent) {
    if (reduce || !containerRef.current) return;
    if (window.matchMedia("(pointer: coarse)").matches) return;
    const rect = containerRef.current.getBoundingClientRect();
    px.set(((e.clientX - rect.left) / rect.width) * 2 - 1);
    py.set(((e.clientY - rect.top) / rect.height) * 2 - 1);
  }

  function onPointerLeave() {
    px.set(0);
    py.set(0);
  }

  return (
    <div
      ref={containerRef}
      onPointerMove={onPointerMove}
      onPointerLeave={onPointerLeave}
      className="group/hero relative mx-auto mt-14 w-full max-w-4xl sm:mt-20"
      style={{ perspective: 1400 }}
    >
      {/* Floating context cards — desktop only */}
      <FloatingCard
        className="left-[-7%] top-[16%] hidden lg:flex"
        depth={1.4}
        sx={sx}
        sy={sy}
        delay={0.9}
        reduce={!!reduce}
      >
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-blue-50 text-[10px] font-semibold text-blue-600">
            H
          </div>
          <div>
            <p className="text-[12px] font-semibold text-text">Hassan</p>
            <p className="text-[11px] text-text-muted">2/3 updated today</p>
          </div>
          <span className="ml-1 h-1.5 w-1.5 rounded-full bg-warning" aria-hidden="true" />
        </div>
      </FloatingCard>

      <FloatingCard
        className="right-[-6%] top-[8%] hidden lg:flex"
        depth={2.2}
        sx={sx}
        sy={sy}
        delay={1.05}
        reduce={!!reduce}
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-info-bg text-info">
            <GitPullRequest className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="text-[12px] font-semibold text-text">Authentication</p>
            <p className="text-[11px] text-text-muted">In progress · PR #218</p>
          </div>
        </div>
      </FloatingCard>

      <FloatingCard
        className="bottom-[20%] left-[-8%] hidden lg:flex"
        depth={2.8}
        sx={sx}
        sy={sy}
        delay={1.2}
        reduce={!!reduce}
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-warning-bg text-warning">
            <CalendarClock className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="text-[12px] font-semibold text-text">Client commitment</p>
            <p className="text-[11px] text-text-muted">Updated build · due Friday</p>
          </div>
        </div>
      </FloatingCard>

      <FloatingCard
        className="bottom-[10%] right-[-5%] hidden lg:flex"
        depth={1.8}
        sx={sx}
        sy={sy}
        delay={1.35}
        reduce={!!reduce}
      >
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-danger-bg text-danger">
            <AlertCircle className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="text-[12px] font-semibold text-text">1 blocker</p>
            <p className="text-[11px] text-text-muted">Staging credentials</p>
          </div>
        </div>
      </FloatingCard>

      {/* The product frame — CSS-driven entrance (paints before hydration),
          Motion-driven pointer tilt inside. */}
      <div className="hero-frame-enter">
        <motion.div
          className="relative"
          style={reduce ? undefined : { rotateX, rotateY, transformStyle: "preserve-3d" }}
        >
          <ProductFrame page="overview" contentClassName="min-h-[380px]">
            <AdminOverviewMock />
          </ProductFrame>

          {/* Pointer highlight */}
          {!reduce && (
            <motion.div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity duration-500 group-hover/hero:opacity-100"
              style={{ background: glowBackground }}
            />
          )}
        </motion.div>
      </div>

      {/* Canvas shadow base */}
      <div
        aria-hidden="true"
        className="absolute -bottom-8 left-1/2 h-16 w-[78%] -translate-x-1/2 rounded-[100%] bg-primary/10 blur-2xl"
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */

interface FloatingCardProps {
  children: React.ReactNode;
  className?: string;
  /** Higher depth = more pointer drift (px). */
  depth: number;
  sx: ReturnType<typeof useSpring>;
  sy: ReturnType<typeof useSpring>;
  delay: number;
  reduce: boolean;
}

function FloatingCard({ children, className, depth, sx, sy, delay, reduce }: FloatingCardProps) {
  const x = useTransform(sx, [-1, 1], [-depth, depth]);
  const y = useTransform(sy, [-1, 1], [-depth * 0.6, depth * 0.6]);

  return (
    <motion.div
      className={cn("absolute z-10", className)}
      data-reveal
      style={reduce ? undefined : { x, y }}
      initial={reduce ? false : { opacity: 0, y: 12, scale: 0.94 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: motionDuration.slow, ease: motionEase.enter, delay }}
    >
      <div className="rounded-xl border border-border bg-surface px-3.5 py-3 shadow-lg">
        {children}
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */

function AdminOverviewMock() {
  return (
    <div className="space-y-4">
      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { label: "Updated today", value: "4/5", tone: "text-success", hint: "on track" },
          { label: "Needs attention", value: "1", tone: "text-warning", hint: "pending update" },
          { label: "Blocked", value: "1", tone: "text-danger", hint: "credentials" },
          { label: "Commitments", value: "2", tone: "text-text", hint: "due this week" },
        ].map((s) => (
          <div key={s.label} className="rounded-lg border border-border-subtle bg-surface p-3">
            <p className="text-[10px] font-medium uppercase tracking-[0.1em] text-text-muted">
              {s.label}
            </p>
            <p className={cn("mt-1 text-[20px] font-semibold tracking-tight", s.tone)}>{s.value}</p>
            <p className="text-[10.5px] text-text-muted">{s.hint}</p>
          </div>
        ))}
      </div>

      {/* Team rows */}
      <div className="space-y-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">
          Team today
        </p>
        {[
          { name: "H", person: "Hassan", meta: "Mythos · auth module", status: "All updated", tone: "success" },
          { name: "M", person: "Mazar", meta: "Mythos · QA release", status: "Blocked", tone: "danger" },
          { name: "S", person: "Suhaib", meta: "Relay · lead flow", status: "2/3 updated", tone: "warning" },
        ].map((row) => (
          <div
            key={row.person}
            className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-surface px-3.5 py-2.5"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-blue-50 text-[9px] font-semibold text-blue-600">
                {row.name}
              </div>
              <div className="min-w-0">
                <p className="truncate text-[12.5px] font-semibold text-text">{row.person}</p>
                <p className="truncate text-[10.5px] text-text-muted">{row.meta}</p>
              </div>
            </div>
            <span
              className={cn(
                "flex-shrink-0 rounded-md border px-2 py-[3px] text-[10px] font-medium",
                row.tone === "success" && "border-success-border bg-success-bg text-success",
                row.tone === "danger" && "border-danger-border bg-danger-bg text-danger",
                row.tone === "warning" && "border-warning-border bg-warning-bg text-warning",
              )}
            >
              {row.status}
            </span>
          </div>
        ))}
      </div>

      {/* Commitment strip */}
      <div className="flex items-center gap-2.5 rounded-lg border border-border-subtle bg-surface px-3.5 py-2.5">
        <CheckCircle2 className="h-3.5 w-3.5 flex-shrink-0 text-primary" />
        <p className="min-w-0 flex-1 truncate text-[11.5px] text-text-secondary">
          <span className="font-medium text-text">Commitment:</span> send updated Mythos build —
          Friday
        </p>
        <span className="flex-shrink-0 rounded-md bg-primary-subtle px-2 py-[3px] text-[10px] font-medium text-primary">
          Confirmed
        </span>
      </div>
    </div>
  );
}
