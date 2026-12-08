"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { motion, useReducedMotion, AnimatePresence } from "motion/react";
import { Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { motionDuration, motionEase } from "@/components/motion/motion-tokens";
import { useAuthed } from "./lib/use-authed";

const NAV_LINKS = [
  { href: "#product", label: "Product" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#for-teams", label: "For teams" },
  { href: "/pricing", label: "Pricing" },
  { href: "/docs", label: "Docs" },
];

export function MarketingNavbar() {
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const reduce = useReducedMotion();
  const isAuthed = useAuthed();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Lock body scroll while the mobile menu is open.
  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  const primaryHref = isAuthed ? "/today" : "/signup";
  const primaryLabel = isAuthed ? "Open Kept" : "Get started";

  return (
    <header className="nav-enter fixed inset-x-0 top-0 z-50">
      <div
        className={cn(
          "mx-auto flex h-16 max-w-6xl items-center justify-between px-5 transition-all duration-300 sm:px-8",
          scrolled && "h-14",
        )}
      >
        <div
          className={cn(
            "pointer-events-none absolute inset-0 border-b transition-all duration-300",
            scrolled
              ? "border-border bg-canvas/85 shadow-sm backdrop-blur-md"
              : "border-transparent bg-transparent",
          )}
          aria-hidden="true"
        />

        {/* Brand */}
        <Link href="/" className="relative z-10 flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary shadow-sm">
            <span className="text-[13px] font-bold text-primary-foreground">K</span>
          </div>
          <span className="text-[16px] font-semibold tracking-tight text-text">Kept</span>
        </Link>

        {/* Desktop nav */}
        <nav className="relative z-10 hidden items-center gap-1 md:flex" aria-label="Main">
          {NAV_LINKS.map((link) =>
            link.href.startsWith("/") ? (
              <Link
                key={link.href}
                href={link.href}
                className="rounded-lg px-3 py-2 text-[13.5px] font-medium text-text-secondary transition-colors duration-150 hover:bg-surface-muted hover:text-text"
              >
                {link.label}
              </Link>
            ) : (
              <a
                key={link.href}
                href={link.href}
                className="rounded-lg px-3 py-2 text-[13.5px] font-medium text-text-secondary transition-colors duration-150 hover:bg-surface-muted hover:text-text"
              >
                {link.label}
              </a>
            ),
          )}
        </nav>

        {/* Actions */}
        <div className="relative z-10 hidden items-center gap-2.5 md:flex">
          <Link
            href="/login"
            data-analytics="sign_in_click"
            className="rounded-lg px-3.5 py-2 text-[13.5px] font-medium text-text-secondary transition-colors duration-150 hover:bg-surface-muted hover:text-text"
          >
            Sign in
          </Link>
          <Link
            href={primaryHref}
            data-analytics="hero_cta"
            className="inline-flex h-9 items-center justify-center rounded-lg bg-primary px-4 text-[13.5px] font-medium text-primary-foreground shadow-sm transition-all duration-150 hover:bg-primary-hover active:scale-[0.98]"
          >
            {primaryLabel}
          </Link>
        </div>

        {/* Mobile menu button */}
        <button
          type="button"
          className="relative z-10 flex h-9 w-9 items-center justify-center rounded-lg text-text-secondary transition-colors hover:bg-surface-muted hover:text-text md:hidden"
          aria-expanded={menuOpen}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          onClick={() => setMenuOpen((v) => !v)}
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile menu */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            className="fixed inset-0 top-14 z-40 bg-canvas/98 backdrop-blur-md md:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: motionDuration.fast }}
          >
            <motion.nav
              className="flex flex-col gap-1 px-5 py-6"
              aria-label="Mobile"
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: motionDuration.normal, ease: motionEase.enter, delay: 0.05 }}
            >
              {NAV_LINKS.map((link) =>
                link.href.startsWith("/") ? (
                  <Link
                    key={link.href}
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                    className="rounded-lg px-3 py-3.5 text-[16px] font-medium text-text transition-colors hover:bg-surface-muted"
                  >
                    {link.label}
                  </Link>
                ) : (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMenuOpen(false)}
                    className="rounded-lg px-3 py-3.5 text-[16px] font-medium text-text transition-colors hover:bg-surface-muted"
                  >
                    {link.label}
                  </a>
                ),
              )}
              <div className="mt-4 flex flex-col gap-2.5 border-t border-border pt-5">
                <Link
                  href={primaryHref}
                  data-analytics="hero_cta"
                  className="flex h-11 items-center justify-center rounded-lg bg-primary text-[15px] font-medium text-primary-foreground shadow-sm"
                >
                  {primaryLabel}
                </Link>
                <Link
                  href="/login"
                  data-analytics="sign_in_click"
                  className="flex h-11 items-center justify-center rounded-lg border border-border-strong bg-surface text-[15px] font-medium text-text"
                >
                  Sign in
                </Link>
              </div>
            </motion.nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
