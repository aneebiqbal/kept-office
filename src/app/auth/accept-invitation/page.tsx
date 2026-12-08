"use client";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { signupHrefForRedirect } from "@/lib/auth/redirects";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Loader2, CheckCircle2 } from "lucide-react";
const labels: Record<string, string> = {
  admin: "Admin",
  team_lead: "Team Lead",
  developer: "Developer",
  qa: "QA",
  owner: "Owner",
  ceo: "CEO",
  manager: "Manager",
};
function Invitation() {
  const query = useSearchParams(),
    id = query.get("invitationId") ?? "";
  const path = `/auth/accept-invitation?invitationId=${encodeURIComponent(id)}`;
  const login = `/login?redirect=${encodeURIComponent(path)}`;
  const signup = signupHrefForRedirect(path);
  const [preview, setPreview] = useState<{
    organizationName: string;
    role: string;
    purpose: string;
    accepted: boolean;
  } | null>(null);
  const [error, setError] = useState("");
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [confirmationSent, setConfirmationSent] = useState(false);
  const [confirmationCode, setConfirmationCode] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    if (!id || id.length > 200) {
      setError("Invalid invitation link");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    setNeedsLogin(false);
    setNeedsConfirmation(false);
    setConfirmationSent(false);
    setConfirmationCode("");
    setPreview(null);
    fetch(`/api/invites/neon?invitationId=${encodeURIComponent(id)}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        const result = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) {
          const confirmation = [
            "EMAIL_NOT_VERIFIED",
            "EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION",
            "EMAIL_VERIFICATION_REQUIRED_BEFORE_ACCEPTING_OR_REJECTING_INVITATION",
          ].includes(result.code);
          setNeedsConfirmation(confirmation);
          if (confirmation) return;
          setNeedsLogin(
            response.status === 401 ||
              (response.status === 403 &&
                [
                  "INVITATION_EMAIL_MISMATCH",
                  "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION",
                ].includes(result.code)),
          );
          setError(
            response.status === 401
              ? ""
              : result.error || "Invitation unavailable",
          );
        } else setPreview(result);
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError("Could not load the invitation. Please try again.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [id, retry]);
  async function accept() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/invites/neon", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invitationId: id }),
      });
      const result = await response.json();
      if (!response.ok) {
        const confirmation = [
          "EMAIL_NOT_VERIFIED",
          "EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION",
          "EMAIL_VERIFICATION_REQUIRED_BEFORE_ACCEPTING_OR_REJECTING_INVITATION",
        ].includes(result.code);
        setNeedsConfirmation(confirmation);
        if (confirmation) return;
        setNeedsLogin(
          response.status === 401 ||
            (response.status === 403 &&
              [
                "INVITATION_EMAIL_MISMATCH",
                "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION",
              ].includes(result.code)),
        );
        if (response.status === 401) return;
        throw Error(result.error || "Could not accept invitation");
      }
      setPreview((current) =>
        current ? { ...current, ...result, accepted: true } : null,
      );
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Could not accept invitation",
      );
    } finally {
      setBusy(false);
    }
  }
  async function confirmEmail(action: "send" | "confirm") {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/invites/neon/confirm-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          invitationId: id,
          ...(action === "confirm" ? { code: confirmationCode } : {}),
        }),
      });
      const result = await response.json();
      if (!response.ok) {
        if (result.emailConfirmed === true) {
          setNeedsConfirmation(false);
          setRetry((value) => value + 1);
        }
        if (response.status === 401) {
          setNeedsConfirmation(false);
          setNeedsLogin(true);
        }
        throw Error(
          result.error || "Could not confirm the invitation. Please try again.",
        );
      }
      if (action === "send") setConfirmationSent(true);
      else {
        setNeedsConfirmation(false);
        setPreview({ ...result, accepted: true });
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Could not confirm the invitation",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-md space-y-4 p-8">
        {loading ? (
          <div
            role="status"
            className="flex items-center gap-2 text-sm text-text-muted"
          >
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading invitation
          </div>
        ) : (
          <>
            <h1 className="text-xl font-semibold text-text">
              {preview?.accepted
                ? "You’re ready"
                : needsLogin
                  ? "Sign in to accept"
                  : "Organization invitation"}
            </h1>
            {error && (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            )}
            {needsConfirmation ? (
              <div className="space-y-4">
                <p className="text-sm text-text-muted">
                  Confirm your email once to accept this invitation. Neon will
                  send a confirmation code to your signed-in email address.
                </p>
                {confirmationSent ? (
                  <form
                    className="space-y-3"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void confirmEmail("confirm");
                    }}
                  >
                    <label
                      htmlFor="invitation-confirmation-code"
                      className="block text-sm font-medium text-text"
                    >
                      Email confirmation code
                    </label>
                    <Input
                      id="invitation-confirmation-code"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6,8}"
                      minLength={6}
                      maxLength={8}
                      value={confirmationCode}
                      onChange={(event) =>
                        setConfirmationCode(event.target.value)
                      }
                      required
                      disabled={busy}
                    />
                    <Button loading={busy} type="submit">
                      Accept invitation
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => confirmEmail("send")}
                    >
                      Resend confirmation code
                    </Button>
                  </form>
                ) : (
                  <Button loading={busy} onClick={() => confirmEmail("send")}>
                    Send confirmation code
                  </Button>
                )}
              </div>
            ) : needsLogin ? (
              <>
                <p className="text-sm text-text-muted">
                  Sign in using the email address that received this invitation.
                  You’ll return here to accept and join the organization.
                </p>
                <Link
                  href={login}
                  className="inline-block rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
                >
                  Sign in
                </Link>
                <p className="text-sm text-text-muted">
                  New to Kept?{" "}
                  <Link
                    href={signup}
                    className="font-medium text-primary hover:underline"
                  >
                    Create an account
                  </Link>
                </p>
              </>
            ) : preview ? (
              <>
                {preview.accepted ? (
                  <>
                    <CheckCircle2 className="h-8 w-8 text-success" />
                    <p className="text-sm text-text-muted">
                      {preview.purpose === "admin_access"
                        ? "Your invitation access is enabled."
                        : `You have joined ${preview.organizationName} as ${labels[preview.role] ?? preview.role}.`}
                    </p>
                    <Link
                      href={
                        preview.purpose === "admin_access"
                          ? "/settings"
                          : "/today"
                      }
                      className="inline-block rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
                    >
                      Open Kept
                    </Link>
                  </>
                ) : (
                  <>
                    <p className="text-sm text-text-muted">
                      {preview.purpose === "admin_access"
                        ? `Enable invitation access for your existing administrator account in ${preview.organizationName}.`
                        : `Join ${preview.organizationName} as ${labels[preview.role] ?? preview.role}.`}
                    </p>
                    <Button loading={busy} onClick={accept}>
                      {preview.purpose === "admin_access"
                        ? "Enable invitations"
                        : "Accept invitation"}
                    </Button>
                  </>
                )}
              </>
            ) : (
              <Button
                variant="secondary"
                onClick={() => setRetry((v) => v + 1)}
              >
                Try again
              </Button>
            )}
          </>
        )}
      </Card>
    </div>
  );
}
export default function NeonInvitationPage() {
  return (
    <Suspense
      fallback={
        <p className="p-8 text-sm text-text-muted">Loading invitation…</p>
      }
    >
      <Invitation />
    </Suspense>
  );
}
