"use client";

import { useRouter } from "next/navigation";
import { CornerDownLeft, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export interface SearchEntry {
  slug: string;
  href: string;
  title: string;
  description: string;
  headings: { id: string; text: string; level: number }[];
}

interface Result {
  href: string;
  title: string;
  subtitle: string;
}

/**
 * Client-side search across documentation page titles and headings.
 */
export function DocsSearch({
  entries,
  className = "",
}: {
  entries: SearchEntry[];
  className?: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const results = useMemo<Result[]>(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];

    const found: Result[] = [];
    for (const entry of entries) {
      const title = entry.title.toLowerCase();
      const description = entry.description.toLowerCase();

      if (title.includes(needle) || description.includes(needle)) {
        found.push({ href: entry.href, title: entry.title, subtitle: entry.description });
      }
      for (const heading of entry.headings) {
        if (heading.text.toLowerCase().includes(needle)) {
          found.push({
            href: `${entry.href}#${heading.id}`,
            title: entry.title,
            subtitle: heading.text,
          });
        }
      }
    }
    return found.slice(0, 12);
  }, [entries, query]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  // Focus the field with the usual shortcut.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        inputRef.current?.focus();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Close the result list when the pointer goes elsewhere.
  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function go(result: Result) {
    setOpen(false);
    setQuery("");
    router.push(result.href);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      setOpen(false);
      inputRef.current?.blur();
      return;
    }
    if (results.length === 0) return;

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setCursor((value) => (value + 1) % results.length);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setCursor((value) => (value - 1 + results.length) % results.length);
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const result = results[cursor];
      if (result) go(result);
    }
  }

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div className="relative">
        <Search
          size={14}
          aria-hidden="true"
          className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-faint"
        />
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="docs-search-results"
          aria-label="Search documentation"
          placeholder="Search documentation"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className="h-8 w-full rounded-md border border-line bg-surface-2 pl-8 pr-12 text-[13px] text-fg placeholder:text-fg-faint outline-none transition-colors duration-150 focus:border-line-strong focus:ring-2 focus:ring-ring [&::-webkit-search-cancel-button]:appearance-none"
        />
        <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-surface px-1.5 py-0.5 font-mono text-[10px] text-fg-faint sm:block">
          ⌘K
        </kbd>
      </div>

      {open && query.trim() !== "" && (
        <div id="docs-search-results" className="docs-search-results" role="listbox">
          {results.length === 0 ? (
            <p className="docs-search-empty">No results for “{query.trim()}”.</p>
          ) : (
            results.map((result, index) => (
              <a
                key={`${result.href}-${index}`}
                role="option"
                aria-selected={index === cursor}
                href={result.href}
                data-active={index === cursor}
                className="docs-search-result"
                onClick={(event) => {
                  event.preventDefault();
                  go(result);
                }}
                onMouseEnter={() => setCursor(index)}
              >
                <span className="docs-search-result-title">{result.title}</span>
                {result.subtitle && (
                  <span className="docs-search-result-heading">{result.subtitle}</span>
                )}
              </a>
            ))
          )}
          {results.length > 0 && (
            <p className="flex items-center gap-1.5 border-t border-line/70 px-3 py-2 text-[11px] text-fg-faint">
              <CornerDownLeft size={11} aria-hidden="true" />
              Enter to open · Esc to close
            </p>
          )}
        </div>
      )}
    </div>
  );
}
