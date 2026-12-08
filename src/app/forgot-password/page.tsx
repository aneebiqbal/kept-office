"use client";

import { Suspense, useState } from "react";
import { Mail, ArrowLeft, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Card } from "@/components/ui/card";

function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        return;
      }

      setSent(true);
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6 py-12">
        <Card className="w-full max-w-[420px] p-8 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
          <h1 className="mt-4 text-lg font-semibold text-text">Check your email</h1>
          <p className="mt-2 text-sm text-text-muted">
            If an account exists for {email}, we&apos;ve sent a password reset link.
          </p>
          <a href="/login" className="mt-6 inline-block text-sm font-medium text-primary hover:underline">
            Back to sign in
          </a>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-[420px]">
        <div className="mb-8 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-primary-subtle">
            <Mail className="h-5 w-5 text-primary" />
          </div>
          <h1 className="mt-4 text-xl font-semibold text-text">Forgot password?</h1>
          <p className="mt-2 text-sm text-text-muted">Enter your email and we&apos;ll send you a reset link.</p>
        </div>

        {error && (
          <div className="mb-5 rounded-lg border border-danger/20 bg-danger-bg px-3.5 py-2.5 text-[13px] text-danger">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label="Email" htmlFor="reset-email">
            <Input
              id="reset-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              required
            />
          </FormField>
          <Button type="submit" className="w-full" loading={isLoading} disabled={isLoading || !email.trim()}>
            Send reset link
          </Button>
        </form>

        <a href="/login" className="mt-6 flex items-center justify-center gap-1.5 text-sm text-text-muted hover:text-text">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sign in
        </a>
      </div>
    </div>
  );
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center">
        <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    }>
      <ForgotPasswordForm />
    </Suspense>
  );
}
