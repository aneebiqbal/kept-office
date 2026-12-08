"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { googleHrefForRedirect, internalRedirect } from "@/lib/auth/redirects";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const inviteToken = searchParams.get("invite");
  const redirect = internalRedirect(searchParams.get("redirect"));
  const googleHref = googleHrefForRedirect(
    inviteToken
      ? `/invite/${encodeURIComponent(inviteToken)}`
      : (redirect ?? "/projects"),
  );
  const signInHref = inviteToken
    ? `/login?redirect=${encodeURIComponent(`/invite/${inviteToken}`)}`
    : redirect
      ? `/login?redirect=${encodeURIComponent(redirect)}`
      : "/login";
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [verificationRequired, setVerificationRequired] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setVerificationRequired(false);
    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim().toLowerCase(),
          password,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        setError(data.error ?? "Sign up failed");
        return;
      }

      if (data.verificationRequired) {
        setVerificationRequired(true);
        return;
      }
      router.push(
        inviteToken
          ? `/invite/${encodeURIComponent(inviteToken)}`
          : (redirect ?? "/onboarding"),
      );
      router.refresh();
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-primary">
            <span className="text-lg font-bold text-white">K</span>
          </div>
          <h1 className="mt-4 text-xl font-semibold text-text">
            Create your account
          </h1>
          <p className="mt-2 text-sm text-text-muted">
            {inviteToken || redirect?.startsWith("/auth/accept-invitation?")
              ? "Create your account with the email address this invitation was sent to."
              : "Start your workspace in under a minute."}
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-lg border border-danger/20 bg-danger-bg px-3.5 py-2.5 text-[13px] text-danger">
            {error}
          </div>
        )}

        {verificationRequired && (
          <p
            role="status"
            className="mb-5 rounded-lg border border-border bg-surface-muted px-3.5 py-2.5 text-sm text-text-secondary"
          >
            Your account was created. Your workspace still requires email
            verification. Complete it before signing in. If no verification link
            is available, ask your administrator to check the email verification
            settings.
          </p>
        )}

        <a
          href={googleHref}
          className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-border bg-surface px-4 py-2.5 text-[13px] font-medium text-text transition-all duration-150 hover:bg-surface-muted active:scale-[0.98]"
        >
          <svg className="h-4 w-4" viewBox="0 0 24 24">
            <path
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              fill="#4285F4"
            />
            <path
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              fill="#34A853"
            />
            <path
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              fill="#FBBC05"
            />
            <path
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              fill="#EA4335"
            />
          </svg>
          Continue with Google
        </a>

        <div className="my-5 flex items-center gap-3">
          <div className="h-px flex-1 bg-border-subtle"></div>
          <span className="text-[11px] text-text-faint">or</span>
          <div className="h-px flex-1 bg-border-subtle"></div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label="Name" htmlFor="signup-name">
            <Input
              id="signup-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              required
            />
          </FormField>
          <FormField label="Work email" htmlFor="signup-email">
            <Input
              id="signup-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              required
            />
          </FormField>
          <FormField label="Password" htmlFor="signup-password">
            <Input
              id="signup-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              required
              minLength={8}
            />
          </FormField>
          <Button
            type="submit"
            className="w-full"
            loading={isLoading}
            disabled={isLoading}
          >
            Create account
          </Button>
        </form>

        <p className="mt-6 text-center text-sm text-text-muted">
          Already have an account?{" "}
          <a
            href={signInHref}
            className="font-medium text-primary hover:underline"
          >
            Sign in
          </a>
        </p>

        <p className="mt-4 text-center text-[11px] text-text-faint">
          Free for the first 30 organizations during early access.
        </p>
      </div>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      }
    >
      <SignupForm />
    </Suspense>
  );
}
