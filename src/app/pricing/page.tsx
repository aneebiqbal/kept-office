import Link from "next/link";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

const FEATURES = [
  "Project knowledge imports",
  "Weekly planning",
  "Developer daily execution",
  "Client-aware AI replies",
  "Commitment tracking",
  "QA workflows",
  "GitHub evidence",
  "Team management",
];

export default function PricingPage() {
  return (
    <div className="min-h-screen">
      {/* Nav */}
      <nav className="border-b border-border-subtle px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <span className="text-sm font-bold text-white">K</span>
            </div>
            <span className="text-lg font-semibold text-text tracking-tight">Kept</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/login" className="text-sm text-text-muted hover:text-text">Sign in</Link>
            <Link href="/signup">
              <Button size="sm">Get Started</Button>
            </Link>
          </div>
        </div>
      </nav>

      {/* Pricing */}
      <div className="mx-auto max-w-3xl px-6 py-20 text-center">
        <h1 className="text-3xl font-semibold tracking-tight text-text md:text-4xl">
          Simple while we&apos;re early.
        </h1>
        <p className="mt-4 text-lg text-text-muted">
          Free for the first 30 organizations during early access.
        </p>

        <div className="mx-auto mt-12 max-w-md">
          <div className="rounded-2xl border border-border-subtle p-8">
            <div className="text-sm font-medium text-primary uppercase tracking-wider">Early Access</div>
            <div className="mt-3">
              <span className="text-4xl font-semibold text-text">$0</span>
              <span className="text-text-muted">/month</span>
            </div>
            <p className="mt-2 text-sm text-text-muted">
              Free for the first 30 organizations.
            </p>
            <div className="mt-6 space-y-3 text-left">
              {FEATURES.map((feature) => (
                <div key={feature} className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-success" />
                  <span className="text-sm text-text">{feature}</span>
                </div>
              ))}
            </div>
            <Link href="/signup" className="mt-8 block">
              <Button className="w-full">Start Free</Button>
            </Link>
            <p className="mt-4 text-xs text-text-faint">
              Paid plans will come later. Founding organizations will receive advance notice before pricing changes.
            </p>
          </div>
        </div>

        <p className="mt-12 text-sm text-text-muted">
          Free for the first 30 organizations. Additional organizations may request access.
        </p>
      </div>

      {/* Footer */}
      <footer className="border-t border-border-subtle px-6 py-8">
        <div className="mx-auto flex max-w-5xl items-center justify-between text-xs text-text-faint">
          <span>&copy; 2026 Kept</span>
          <div className="flex items-center gap-4">
            <span>Privacy</span>
            <span>Terms</span>
            <span>support@bpulse.dev</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
