"use client";

import { useEffect, useState } from "react";

export interface TocHeading {
  id: string;
  text: string;
  level: number;
}

/**
 * "On this page" navigation with a scroll spy.
 *
 * The active heading is the last one whose top edge has passed the reading
 * line, which keeps the highlight stable while the reader scrolls.
 */
export function DocsToc({ headings }: { headings: TocHeading[] }) {
  const [activeId, setActiveId] = useState<string | null>(headings[0]?.id ?? null);

  useEffect(() => {
    if (headings.length === 0) return;

    let frame = 0;

    function update() {
      frame = 0;
      const line = 96;
      let current: string | null = headings[0]?.id ?? null;

      for (const heading of headings) {
        const element = document.getElementById(heading.id);
        if (!element) continue;
        if (element.getBoundingClientRect().top <= line) {
          current = heading.id;
        }
      }

      // At the very bottom of the page the last heading is always relevant.
      if (window.innerHeight + window.scrollY >= document.body.scrollHeight - 8) {
        current = headings[headings.length - 1]?.id ?? current;
      }

      setActiveId((previous) => (previous === current ? previous : current));
    }

    function onScroll() {
      if (frame) return;
      frame = window.requestAnimationFrame(update);
    }

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [headings]);

  if (headings.length === 0) return null;

  return (
    <nav aria-label="On this page">
      <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-faint">
        On this page
      </p>
      <ul className="space-y-px">
        {headings.map((heading) => (
          <li key={heading.id}>
            <a
              href={`#${heading.id}`}
              className="docs-toc-link"
              data-level={heading.level}
              data-active={activeId === heading.id}
              aria-current={activeId === heading.id ? "true" : undefined}
            >
              {heading.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
