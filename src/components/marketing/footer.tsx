import Link from "next/link";

/**
 * Marketing footer — minimal, honest. Only links that exist.
 */
export function MarketingFooter() {
  return (
    <footer className="border-t border-border-subtle bg-canvas">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8">
        <div className="flex flex-col items-start justify-between gap-8 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary shadow-sm">
              <span className="text-[11px] font-bold text-primary-foreground">K</span>
            </div>
            <div>
              <p className="text-[14px] font-semibold tracking-tight text-text">Kept</p>
              <p className="text-[11.5px] text-text-muted">Execution OS for software teams</p>
            </div>
          </div>

          <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2">
            <a
              href="#product"
              className="text-[13px] font-medium text-text-secondary transition-colors hover:text-text"
            >
              Product
            </a>
            <a
              href="#how-it-works"
              className="text-[13px] font-medium text-text-secondary transition-colors hover:text-text"
            >
              How it works
            </a>
            <a
              href="#for-teams"
              className="text-[13px] font-medium text-text-secondary transition-colors hover:text-text"
            >
              For teams
            </a>
            <Link
              href="/docs"
              className="text-[13px] font-medium text-text-secondary transition-colors hover:text-text"
            >
              Docs
            </Link>
            <Link
              href="/login"
              className="text-[13px] font-medium text-text-secondary transition-colors hover:text-text"
            >
              Sign in
            </Link>
          </nav>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-border-subtle pt-6 sm:flex-row sm:items-center">
          <p className="text-[12px] text-text-muted">© 2026 Kept</p>
          <p className="font-mono text-[11px] text-text-muted">
            Know what everyone owns. See what changed. Keep what you promised.
          </p>
        </div>
      </div>
    </footer>
  );
}
