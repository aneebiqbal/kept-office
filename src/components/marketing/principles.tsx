import { SectionHeader } from "./lib/section-header";
import { Reveal } from "@/components/motion/reveal";
import { Stagger } from "@/components/motion/stagger";
import { PRINCIPLES, TRUST_POINTS } from "./lib/marketing-data";

/**
 * Product principles — quiet, editorial, minimal.
 * No big cards. Just conviction, typeset.
 */
export function Principles() {
  return (
    <section className="relative border-t border-border-subtle bg-canvas py-24 sm:py-32">
      <div className="mx-auto max-w-6xl px-5 sm:px-8">
        <SectionHeader eyebrow="Principles" title="How we build." />

        <Stagger className="mx-auto mt-14 grid max-w-4xl gap-x-12 gap-y-10 sm:grid-cols-2" interval={0.1}>
          {PRINCIPLES.map((p) => (
            <div key={p.id} className="max-w-sm">
              <p className="font-mono text-[11px] font-medium text-primary">
                {String(PRINCIPLES.indexOf(p) + 1).padStart(2, "0")}
              </p>
              <h3 className="mt-2.5 text-[17px] font-semibold tracking-tight text-text">
                {p.title}
              </h3>
              <p className="mt-2 text-[14px] leading-relaxed text-text-muted">{p.body}</p>
            </div>
          ))}
        </Stagger>

        {/* Trust line */}
        <Reveal delay={0.2}>
          <div className="mx-auto mt-20 max-w-3xl border-t border-border-subtle pt-8">
            <ul className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
              {TRUST_POINTS.map((point) => (
                <li key={point} className="flex items-center gap-2 text-[12.5px] text-text-muted">
                  <span className="h-1 w-1 rounded-full bg-success" aria-hidden="true" />
                  {point}
                </li>
              ))}
            </ul>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
