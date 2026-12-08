import Link from "next/link";
import { ArrowLeft, ArrowRight } from "lucide-react";

import { docHref, getDocNeighbours, type DocPage } from "@/lib/docs/source";
import { MarkdownContent } from "./markdown";
import { DocsToc } from "./toc";

/**
 * The body of a documentation page: the rendered document, the "on this page"
 * outline and the previous/next pager.
 */
export function DocArticle({ doc }: { doc: DocPage }) {
  const { previous, next } = getDocNeighbours(doc.slug);

  return (
    <div className="mx-auto flex w-full max-w-[1200px] gap-10 px-5 py-9 sm:px-8 lg:py-12">
      <article className="min-w-0 flex-1">
        <div className="mx-auto max-w-[44rem]">
          {doc.headings.length > 0 && (
            <details className="mb-7 rounded-lg border border-line bg-surface px-4 py-3 xl:hidden">
              <summary className="cursor-pointer select-none text-[13px] font-medium text-fg">
                On this page
              </summary>
              <div className="mt-3">
                <DocsToc headings={doc.headings} />
              </div>
            </details>
          )}

          <MarkdownContent blocks={doc.blocks} />

          {(previous || next) && (
            <nav aria-label="Previous and next page" className="mt-14 border-t border-line pt-8">
              <div className="grid gap-3 sm:grid-cols-2">
                {previous ? (
                  <Link href={docHref(previous.slug)} className="docs-pager-link">
                    <span className="docs-pager-label flex items-center gap-1.5">
                      <ArrowLeft size={12} aria-hidden="true" />
                      Previous
                    </span>
                    <span className="docs-pager-title">{previous.title}</span>
                  </Link>
                ) : (
                  <span aria-hidden="true" />
                )}

                {next && (
                  <Link
                    href={docHref(next.slug)}
                    className="docs-pager-link sm:col-start-2 sm:text-right"
                  >
                    <span className="docs-pager-label flex items-center gap-1.5 sm:justify-end">
                      Next
                      <ArrowRight size={12} aria-hidden="true" />
                    </span>
                    <span className="docs-pager-title">{next.title}</span>
                    {next.description && (
                      <span className="docs-pager-description block">{next.description}</span>
                    )}
                  </Link>
                )}
              </div>
            </nav>
          )}
        </div>
      </article>

      {doc.headings.length > 0 && (
        <aside className="hidden w-[212px] shrink-0 xl:block">
          <div className="scroll-thin sticky top-[76px] max-h-[calc(100vh-96px)] overflow-y-auto pb-12">
            <DocsToc headings={doc.headings} />
          </div>
        </aside>
      )}
    </div>
  );
}
