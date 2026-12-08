import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Reveal } from "@/components/motion/reveal";

interface SectionHeaderProps {
  eyebrow: string;
  title: ReactNode;
  body?: ReactNode;
  align?: "center" | "left";
  className?: string;
  /** Dark-section variant. */
  dark?: boolean;
}

/**
 * Consistent editorial header for marketing sections:
 * mono eyebrow → display headline → supporting body.
 */
export function SectionHeader({
  eyebrow,
  title,
  body,
  align = "center",
  className,
  dark = false,
}: SectionHeaderProps) {
  return (
    <div
      className={cn(
        "max-w-2xl",
        align === "center" ? "mx-auto text-center" : "text-left",
        className,
      )}
    >
      <Reveal variant="fade">
        <p
          className={cn(
            "mb-4 font-mono text-[11.5px] font-medium uppercase tracking-[0.18em]",
            dark ? "text-text-muted" : "text-text-muted",
          )}
        >
          <span className={cn("mr-2.5 inline-block h-1.5 w-1.5 rounded-full align-middle", dark ? "bg-primary" : "bg-primary")} aria-hidden="true" />
          {eyebrow}
        </p>
      </Reveal>
      <Reveal delay={0.08}>
        <h2
          className={cn(
            "font-display text-3xl sm:text-4xl lg:text-[44px]",
            dark ? "text-text" : "text-text",
          )}
        >
          {title}
        </h2>
      </Reveal>
      {body && (
        <Reveal delay={0.16}>
          <p
            className={cn(
              "mt-5 text-balance text-[16px] leading-relaxed sm:text-lg",
              align === "center" && "mx-auto",
              dark ? "text-text-secondary" : "text-text-muted",
            )}
          >
            {body}
          </p>
        </Reveal>
      )}
    </div>
  );
}
