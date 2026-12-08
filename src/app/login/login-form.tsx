"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { organizationRoleLabel } from "@/domain/types";
import { internalRedirect } from "@/lib/auth/redirects";
import type { AuthProvider } from "@/lib/auth/provider";
import type { MockPersona } from "@/mocks/auth-personas";

export default function LoginForm({
  authProvider,
  mockPersonas,
}: {
  authProvider: AuthProvider;
  mockPersonas: MockPersona[];
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = internalRedirect(searchParams.get("redirect")) ?? "/projects";
  const resetSuccess = searchParams.get("reset") === "success";
  // Provider comes from the server so the UI can never disagree with the
  // server-side auth provider selection.
  const isMock = authProvider === "mock";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Sign in failed");
        return;
      }

      const data = await res.json() as { hasOrg?: boolean };
      if (!data.hasOrg && redirect === "/projects") {
        router.push("/onboarding");
      } else {
        router.push(redirect);
      }
      router.refresh();
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleMockSignIn(userId: string) {
    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/mock-signin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error ?? "Mock sign in failed");
        return;
      }

      const data = await res.json() as { role?: string; hasOrg?: boolean };
      const managerRoles = ["owner", "ceo", "admin", "manager", "team_lead"];
      let dest: string;
      if (!data.hasOrg) {
        dest = "/onboarding";
      } else if (redirect !== "/projects" && redirect !== "/today") {
        dest = redirect;
      } else if (data.role && managerRoles.includes(data.role)) {
        dest = "/overview";
      } else {
        dest = "/today";
      }
      router.push(dest);
      router.refresh();
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen">
      {/* Left panel - branding */}
      <div className="hidden lg:flex lg:w-[45%] flex-col justify-between bg-primary p-12">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-foreground/15">
              <span className="text-lg font-bold text-primary-foreground">K</span>
            </div>
            <span className="text-[18px] font-semibold text-primary-foreground tracking-tight">Kept</span>
          </div>
        </div>
        <div>
          <h2 className="text-[28px] font-semibold leading-tight text-primary-foreground text-balance">
            Know what your team owns.
            <br />
            See what changed.
            <br />
            Close your day with confidence.
          </h2>
          <p className="mt-4 text-[14px] leading-relaxed text-primary-foreground/70 max-w-sm">
            The operating system for software agencies. Track responsibilities, client commitments, and daily evidence in one calm workspace.
          </p>
        </div>
        <p className="text-[12px] text-primary-foreground/40">© 2026 Kept</p>
      </div>

      {/* Right panel - login form */}
      <div className="flex flex-1 items-center justify-center px-6 py-12">
        <div className="w-full max-w-[420px]">
          {/* Mobile logo */}
          <div className="mb-8 lg:hidden">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
                <span className="text-[13px] font-bold text-white">K</span>
              </div>
              <span className="text-[16px] font-semibold text-text tracking-tight">Kept</span>
            </div>
          </div>

          <div className="mb-8">
            <h1 className="text-[20px] font-semibold tracking-tight text-text">
              {isMock ? "Development sign-in" : "Sign in"}
            </h1>
            <p className="mt-1.5 text-[13px] text-text-muted">
              {isMock ? "Select a developer persona to continue." : "Enter your credentials to access your workspace."}
            </p>
          </div>

          {error && (
            <div className="mb-5 rounded-lg border border-danger/20 bg-danger-bg px-3.5 py-2.5 text-[13px] text-danger">
              {error}
            </div>
          )}

          {resetSuccess && (
            <div className="mb-5 rounded-lg border border-success/20 bg-success-bg px-3.5 py-2.5 text-[13px] text-success">
              Password updated. Sign in with your new password.
            </div>
          )}

          {isMock ? (
            <div className="space-y-2">
              {mockPersonas.map((user) => (
                <button
                  key={user.id}
                  onClick={() => handleMockSignIn(user.id)}
                  disabled={isLoading}
                  className="flex w-full items-center gap-3 rounded-xl border border-border-subtle px-4 py-3.5 text-left transition-all duration-150 hover:border-border hover:bg-surface-muted disabled:opacity-50"
                >
                  <Avatar name={user.name} size="sm" />
                  <div className="flex-1">
                    <div className="text-[13px] font-medium text-text">{user.name}</div>
                    <div className="text-[11px] text-text-muted">
                      {organizationRoleLabel(user.role)}
                    </div>
                  </div>
                  <span className="text-[11px] font-medium text-primary">Select</span>
                </button>
              ))}
            </div>
          ) : (
            <>
              <button
                onClick={() => router.push("/api/auth/google")}
                className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-border bg-surface px-4 py-2.5 text-[13px] font-medium text-text transition-all duration-150 hover:bg-surface-muted active:scale-[0.98]"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                Continue with Google
              </button>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-border-subtle"></div>
                <span className="text-[11px] text-text-faint">or</span>
                <div className="h-px flex-1 bg-border-subtle"></div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label htmlFor="email" className="mb-1.5 block text-[12px] font-medium text-text-secondary">
                    Email
                  </label>
                  <input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-[13px] text-text placeholder:text-text-faint transition-colors duration-150 focus:border-primary focus:outline-none"
                    placeholder="you@company.com"
                    autoComplete="email"
                  />
                </div>

                <div>
                  <label htmlFor="password" className="mb-1.5 block text-[12px] font-medium text-text-secondary">
                    Password
                  </label>
                  <input
                    id="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-border bg-surface px-3.5 py-2.5 text-[13px] text-text placeholder:text-text-faint transition-colors duration-150 focus:border-primary focus:outline-none"
                    placeholder="Enter your password"
                    autoComplete="current-password"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="flex w-full items-center justify-center rounded-lg bg-primary px-4 py-2.5 text-[13px] font-medium text-primary-foreground shadow-sm transition-all duration-150 hover:bg-primary-hover active:scale-[0.98] disabled:opacity-50"
                >
                  {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Sign in"}
                </button>
                <a href="/forgot-password" className="mt-3 block text-center text-[12px] text-text-muted hover:text-primary hover:underline">
                  Forgot password?
                </a>
                <p className="mt-5 text-center text-[12px] text-text-muted">
                  No account?{" "}
                  <a href="/signup" className="font-medium text-primary hover:underline">Create one</a>
                </p>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
