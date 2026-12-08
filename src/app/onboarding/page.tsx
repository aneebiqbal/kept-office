"use client";

import { Suspense, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, CheckCircle2, FolderKanban, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Card } from "@/components/ui/card";
import { INVITABLE_ROLES, ORGANIZATION_ROLE_LABELS } from "@/domain/types";

interface OnboardingState {
  step: "create-org" | "invite" | "project" | "done";
  orgName: string;
  orgSlug: string;
  timezone: string;
  plan: "starter" | "growth" | "scale";
  capacity: number;
}

function OnboardingForm() {
  const router = useRouter();
  const [state, setState] = useState<OnboardingState>({
    step: "create-org",
    orgName: "",
    orgSlug: "",
    timezone: "UTC",
    plan: "starter",
    capacity: 50,
  });
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [invites, setInvites] = useState<Array<{ email: string; role: string }>>([]);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("developer");

  async function createOrg() {
    if (!state.orgName.trim()) return;
    setError(null);
    setIsLoading(true);

    try {
      const res = await fetch("/api/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: state.orgName.trim(),
          slug: state.orgSlug.trim() || undefined,
          timezone: state.timezone,
          plan: state.plan,
          ...(state.plan === "scale" ? { capacity: state.capacity } : {}),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to create workspace");
        return;
      }

      setState((s) => ({ ...s, step: "invite" }));
    } catch {
      setError("An unexpected error occurred");
    } finally {
      setIsLoading(false);
    }
  }

  async function sendInvite() {
    if (!inviteEmail.trim()) return;
    setIsLoading(true);
    try {
      const res = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Failed to send invite");
        return;
      }
      setInvites((prev) => [...prev, { email: inviteEmail.trim(), role: inviteRole }]);
      setInviteEmail("");
      setInviteRole("developer");
      if (data.emailDelivered === false && typeof data.inviteUrl === "string") {
        try {
          await navigator.clipboard.writeText(data.inviteUrl);
          setError("Email not sent. Invite link copied to clipboard.");
        } catch {
          setError(`Email not sent. Invite link: ${data.inviteUrl}`);
        }
        return;
      }
      setError(null);
    } catch {
      setError("Failed to send invite");
    } finally {
      setIsLoading(false);
    }
  }

  function finish() {
    router.push("/overview");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-12">
      <div className="w-full max-w-[520px]">
        {/* Progress */}
        <div className="mb-8 flex items-center gap-2">
          {["create-org", "invite", "project"].map((step, i) => (
            <div key={step} className="flex items-center gap-2">
              <div className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                state.step === step ? "bg-primary text-white" :
                ["create-org", "invite", "project", "done"].indexOf(state.step) > i ? "bg-success text-white" :
                "bg-surface-muted text-text-faint"
              }`}>
                {["create-org", "invite", "project", "done"].indexOf(state.step) > i ? "✓" : i + 1}
              </div>
              {i < 2 && <div className="h-px w-8 bg-border-subtle" />}
            </div>
          ))}
        </div>

        {/* Step 1: Create Organization */}
        {state.step === "create-org" && (
          <div>
            <h1 className="text-xl font-semibold text-text">Create your workspace</h1>
            <p className="mt-2 text-sm text-text-muted">Your team&apos;s home for projects, planning, and daily execution.</p>

            {error && (
              <div className="mt-4 rounded-lg border border-danger/20 bg-danger-bg px-3.5 py-2.5 text-[13px] text-danger">
                {error}
              </div>
            )}

            <div className="mt-6 space-y-4">
              <FormField label="Workspace name" htmlFor="org-name">
                <Input
                  id="org-name"
                  value={state.orgName}
                  onChange={(e) => setState((s) => ({ ...s, orgName: e.target.value }))}
                  placeholder="e.g. Breakthrough Pulse"
                  required
                />
              </FormField>
              <FormField label="Workspace URL" htmlFor="org-slug" optional>
                <div className="flex items-center gap-2">
                  <span className="text-sm text-text-faint">kept.app/</span>
                  <Input
                    id="org-slug"
                    value={state.orgSlug}
                    onChange={(e) => setState((s) => ({ ...s, orgSlug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") }))}
                    placeholder="breakthrough-pulse"
                  />
                </div>
              </FormField>
              <FormField label="Timezone" htmlFor="org-tz">
                <select
                  id="org-tz"
                  className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm"
                  value={state.timezone}
                  onChange={(e) => setState((s) => ({ ...s, timezone: e.target.value }))}
                >
                  <option value="UTC">UTC</option>
                  <option value="America/New_York">Eastern Time</option>
                  <option value="America/Chicago">Central Time</option>
                  <option value="America/Denver">Mountain Time</option>
                  <option value="America/Los_Angeles">Pacific Time</option>
                  <option value="Europe/London">London</option>
                  <option value="Europe/Berlin">Berlin</option>
                  <option value="Asia/Karachi">Karachi</option>
                  <option value="Asia/Kolkata">India</option>
                  <option value="Asia/Tokyo">Tokyo</option>
                  <option value="Australia/Sydney">Sydney</option>
                </select>
              </FormField>
            </div>

            <div className="mt-6 space-y-3 rounded-xl border border-border-subtle p-4">
              <h2 className="text-sm font-semibold text-text">Choose your team package</h2>
              <p className="text-sm text-text-muted">Try Kept free for 14 days. No card required. Choose capacity for your whole organization, including owners and pending invitations.</p>
              <label className="block text-sm text-text">Package<select aria-label="Subscription package" className="mt-2 w-full rounded-lg border border-border-subtle bg-surface p-2" value={state.plan} onChange={e=>setState(s=>({...s,plan:e.target.value as OnboardingState["plan"]}))}>
                <option value="starter">Starter - up to 10 members</option>
                <option value="growth">Growth - up to 30 members</option>
                <option value="scale">Scale - 50 to 200 members</option>
              </select></label>
              {state.plan === "scale" && <label className="block text-sm text-text">Scale capacity<input aria-label="Scale member capacity" className="mt-2 w-full rounded-lg border border-border-subtle bg-surface p-2" type="number" min={50} max={200} step={1} value={state.capacity} onChange={e=>setState(s=>({...s,capacity:Number(e.target.value)}))} /></label>}
              <p className="text-xs text-text-muted">Teams with 31-49 members choose Scale at 50 seats. At the end of the trial, the owner or CEO must subscribe to continue. Stripe confirms price and currency before payment.</p>
            </div>
            <Button className="mt-6 w-full" onClick={createOrg} loading={isLoading} disabled={!state.orgName.trim() || isLoading}>
              Start 14-day trial
            </Button>
          </div>
        )}

        {/* Step 2: Invite Team */}
        {state.step === "invite" && (
          <div>
            <h1 className="text-xl font-semibold text-text">Invite your team</h1>
            <p className="mt-2 text-sm text-text-muted">Your 14-day trial has started with {state.plan === "starter" ? 10 : state.plan === "growth" ? 30 : state.capacity} member seats. Add your team now or do this later.</p>

            {error && (
              <div className="mt-4 rounded-lg border border-danger/20 bg-danger-bg px-3.5 py-2.5 text-[13px] text-danger">
                {error}
              </div>
            )}

            <div className="mt-6 space-y-3">
              <div className="flex gap-2">
                <Input
                  placeholder="Email address"
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                />
                <select
                  className="rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                >
                  {INVITABLE_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ORGANIZATION_ROLE_LABELS[role]}
                    </option>
                  ))}
                </select>
                <Button onClick={sendInvite} disabled={!inviteEmail.trim() || isLoading} loading={isLoading}>
                  Send
                </Button>
              </div>

              {invites.length > 0 && (
                <div className="space-y-1">
                  {invites.map((inv, i) => (
                    <div key={i} className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2 text-sm">
                      <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                      <span className="text-text">{inv.email}</span>
                      <span className="text-text-faint">({inv.role})</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="mt-6 flex gap-2">
              <Button onClick={() => setState((s) => ({ ...s, step: "project" }))} className="flex-1">
                Continue
              </Button>
              <Button variant="ghost" onClick={finish}>
                Skip for now
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: First Project */}
        {state.step === "project" && (
          <div>
            <h1 className="text-xl font-semibold text-text">Bring in your first project</h1>
            <p className="mt-2 text-sm text-text-muted">Import a ZIP of project docs or create one manually.</p>

            <div className="mt-6 grid gap-3">
              <div onClick={() => router.push("/imports")} className="cursor-pointer">
                <Card interactive className="p-4">
                  <div className="flex items-center gap-3">
                    <FolderKanban className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-sm font-medium text-text">Import ZIP</p>
                      <p className="text-xs text-text-muted">Extract knowledge, facts, and context</p>
                    </div>
                  </div>
                </Card>
              </div>
              <div onClick={() => router.push("/projects/new")} className="cursor-pointer">
                <Card interactive className="p-4">
                  <div className="flex items-center gap-3">
                    <Zap className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-sm font-medium text-text">Create manually</p>
                      <p className="text-xs text-text-muted">Set up a project from scratch</p>
                    </div>
                  </div>
                </Card>
              </div>
            </div>

            <Button className="mt-6 w-full" onClick={finish}>
              {invites.length > 0 ? "Open Kept" : "Go to workspace"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    }>
      <OnboardingForm />
    </Suspense>
  );
}
