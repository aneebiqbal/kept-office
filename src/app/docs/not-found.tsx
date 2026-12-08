import Link from "next/link";

export default function DocsNotFound() {
  return (
    <div className="mx-auto flex max-w-[44rem] flex-col items-start px-5 py-24 sm:px-8">
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-fg-faint">404</p>
      <h1 className="mt-3 text-[28px] font-semibold tracking-tight text-fg">
        That documentation page does not exist
      </h1>
      <p className="mt-3 text-[15px] leading-relaxed text-fg-muted">
        The link may be out of date. Start from the documentation index, or use the search box to
        find the page you need.
      </p>
      <div className="mt-7 flex flex-wrap gap-3">
        <Link
          href="/docs"
          className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-[13.5px] font-medium text-primary-fg shadow-sm transition-colors hover:bg-primary-hover"
        >
          Documentation home
        </Link>
        <Link
          href="/"
          className="inline-flex h-9 items-center rounded-lg border border-line-strong bg-surface px-4 text-[13.5px] font-medium text-fg transition-colors hover:bg-surface-2"
        >
          Back to Kept
        </Link>
      </div>
    </div>
  );
}
