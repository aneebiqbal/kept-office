"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowLeft, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Card } from "@/components/ui/card";

function ResetPasswordForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const errorParam = searchParams.get("error");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const invalidLink = errorParam === "INVALID_TOKEN" || !token;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError("Password must be at least 8 characters");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match");
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, newPassword: password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong");
        return;
      }

      router.push("/login?reset=success");
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsLoading(false);
    }
  }

  if (invalidLink) {
    return (
      <div className="flex min-h-screen items-center justify-center px-6 py-12">
        <Card className="w-full max-w-[420px] p-8 text-center">
          <AlertCircle className="mx-auto h-10 w-10 text-danger" />
          <h1 className="mt-4 text-lg font-semibold text-text">
            Invalid or expired link
          </h1>
          <p className="mt-2 text-sm text-text-muted">
            This password reset link is no longer valid. Request a new one to
            continue.
          </p>
          <a
            href="/forgot-password"
            className="mt-6 inline-block text-sm font-medium text-primary hover:underline"
          >
            Request a new link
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
            <Lock className="h-5 w-5 text-primary" />
          </div>
          <h1 className="mt-4 text-xl font-semibold text-text">
            Set a new password
          </h1>
          <p className="mt-2 text-sm text-text-muted">
            Enter a new password for your account.
          </p>
        </div>

        {error && (
          <div className="mb-5 rounded-lg border border-danger/20 bg-danger-bg px-3.5 py-2.5 text-[13px] text-danger">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label="New password" htmlFor="reset-new-password">
            <Input
              id="reset-new-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              required
              minLength={8}
              autoComplete="new-password"
            />
          </FormField>
          <FormField label="Confirm password" htmlFor="reset-confirm-password">
            <Input
              id="reset-confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter your new password"
              required
              minLength={8}
              autoComplete="new-password"
            />
          </FormField>
          <Button
            type="submit"
            className="w-full"
            loading={isLoading}
            disabled={isLoading || !password || !confirmPassword}
          >
            Update password
          </Button>
        </form>

        <a
          href="/login"
          className="mt-6 flex items-center justify-center gap-1.5 text-sm text-text-muted hover:text-text"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to sign in
        </a>
      </div>
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
