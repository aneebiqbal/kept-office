"use client";

import { useState, useEffect, Suspense } from "react";
import { useParams, useRouter } from "next/navigation";
import { Loader2, CheckCircle2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type InviteState = "loading" | "invalid" | "expired" | "accepted" | "error" | "wrong-email" | "unauthenticated";

function InviteContent() {
  const params = useParams();
  const router = useRouter();
  const token = params.token as string;
  const invitePath = `/invite/${encodeURIComponent(token ?? "")}`;
  const signInHref = `/login?redirect=${encodeURIComponent(invitePath)}`;
  const [state, setState] = useState<InviteState>("loading");
  const [orgName, setOrgName] = useState("");
  const [role, setRole] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) {
      setState("invalid");
      return;
    }
    acceptInvite();
  }, [token]);

  async function acceptInvite() {
    try {
      const res = await fetch("/api/invites/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await res.json();

      if (res.ok) {
        setState("accepted");
        setOrgName(data.organization?.name ?? "");
        setRole(data.role ?? "");
      } else {
        if (res.status === 401) setState("unauthenticated");
        else if (res.status === 404) setState("invalid");
        else if (res.status === 410) setState("expired");
        else if (res.status === 403) { setState("wrong-email"); setError(data.error ?? ""); }
        else { setState("error"); setError(data.error ?? "Failed to accept invite"); }
      }
    } catch {
      setState("error");
      setError("An unexpected error occurred");
    }
  }

  if (state === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (state === "accepted") {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="w-full max-w-md p-8 text-center">
          <CheckCircle2 className="mx-auto h-12 w-12 text-success" />
          <h1 className="mt-4 text-xl font-semibold text-text">Welcome to {orgName}</h1>
          <p className="mt-2 text-sm text-text-muted">
            You&apos;ve joined as {role}. Your workspace is ready.
          </p>
          <Button className="mt-6 w-full" onClick={() => router.push("/today")}>
            Open Kept
          </Button>
        </Card>
      </div>
    );
  }

  if (state === "unauthenticated") {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="w-full max-w-md p-8 text-center">
          <h1 className="mt-4 text-xl font-semibold text-text">Sign in to accept</h1>
          <p className="mt-2 text-sm text-text-muted">
            Create an account or sign in with the email address this invitation was sent to.
          </p>
          <Button className="mt-6 w-full" onClick={() => router.push(`/signup?invite=${encodeURIComponent(token)}`)}>
            Create an account
          </Button>
          <Button
            className="mt-2 w-full"
            variant="secondary"
            onClick={() => router.push(`/login?redirect=${encodeURIComponent(invitePath)}`)}
          >
            Sign in
          </Button>
        </Card>
      </div>
    );
  }

  if (state === "wrong-email") {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <Card className="w-full max-w-md p-8 text-center">
          <XCircle className="mx-auto h-12 w-12 text-warning" />
          <h1 className="mt-4 text-xl font-semibold text-text">Different account</h1>
          <p className="mt-2 text-sm text-text-muted">{error}</p>
          <Button className="mt-6 w-full" variant="secondary" onClick={() => router.push(signInHref)}>
            Sign in with correct account
          </Button>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-md p-8 text-center">
        <XCircle className="mx-auto h-12 w-12 text-danger" />
        <h1 className="mt-4 text-xl font-semibold text-text">
          {state === "expired" ? "Invite expired" : state === "invalid" ? "Invalid invite" : "Something went wrong"}
        </h1>
        <p className="mt-2 text-sm text-text-muted">
          {state === "expired"
            ? "This invite link has expired. Ask your admin to send a new one."
            : state === "invalid"
              ? "This invite link is invalid or has already been used."
              : error}
        </p>
        <Button className="mt-6 w-full" variant="secondary" onClick={() => router.push(signInHref)}>
          Go to Sign In
        </Button>
      </Card>
    </div>
  );
}

export default function InvitePage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    }>
      <InviteContent />
    </Suspense>
  );
}
