"use client";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  CreditCard,
  RefreshCw,
  Users,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog } from "@/components/ui/dialog";
import type { BillingPrice } from "@/application/billing-service";
import { effectiveCapacity, type Plan } from "@/domain/billing/billing";
import {
  formatMoney,
  periodLabel,
  planAction,
  planNames,
  subscriptionIsCurrent,
  type BillingSummary,
} from "@/domain/billing/presentation";

async function requestStatus(signal?: AbortSignal): Promise<BillingSummary> {
  const response = await fetch("/api/billing", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "refresh" }),
    cache: "no-store",
    signal,
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || "Could not refresh billing");
  return result.billing;
}
const statusNames: Record<string, string> = {
  active: "Active",
  trialing: "Free trial",
  legacy: "Existing workspace",
  past_due: "Payment overdue",
  unpaid: "Payment required",
  incomplete: "Payment incomplete",
  incomplete_expired: "Checkout expired",
  canceled: "Canceled",
  paused: "Paused",
};
const dateLabel = (timestamp: number) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(timestamp * 1000));
export function BillingClient({
  billing,
  prices,
  mock,
  allowTrialSimulation = false,
  checkoutReturn = false,
  checkoutCanceled = false,
  portalReturn = false,
}: {
  billing: BillingSummary;
  prices: BillingPrice[];
  mock: boolean;
  allowTrialSimulation?: boolean;
  checkoutReturn?: boolean;
  checkoutCanceled?: boolean;
  portalReturn?: boolean;
}) {
  const [current, setCurrent] = useState(billing);
  const [capacity, setCapacity] = useState(
    Math.max(
      50,
      Math.min(200, billing.plan === "scale" ? (billing.capacity ?? 50) : 50),
    ),
  );
  const [busy, setBusy] = useState(false),
    [refreshing, setRefreshing] = useState(false),
    [error, setError] = useState("");
  const [selection, setSelection] = useState<{
    plan: Plan;
    seats: number;
  } | null>(null);
  const [notice, setNotice] = useState("");
  const [reviewCancellation, setReviewCancellation] = useState(false);
  const [paymentPhase, setPaymentPhase] = useState<
    "idle" | "checking" | "confirmed" | "waiting"
  >(
    checkoutReturn
      ? billing.subscribed && billing.status === "active"
        ? "confirmed"
        : "checking"
      : "idle",
  );
  useEffect(() => {
    if (!checkoutReturn && !portalReturn) return;
    const controller = new AbortController();
    let active = true,
      attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function poll() {
      try {
        const next = await requestStatus(controller.signal);
        if (!active) return;
        setCurrent(next);
        if (portalReturn) {
          setNotice("Subscription status refreshed.");
          return;
        }
        if (next.subscribed && next.status === "active") {
          setPaymentPhase("confirmed");
          return;
        }
      } catch {
        if (!active) return;
      }
      attempts++;
      if (attempts < 12) timer = setTimeout(poll, 2500);
      else if (portalReturn)
        setError(
          "Could not refresh your subscription. Use Refresh status to try again.",
        );
      else setPaymentPhase("waiting");
    }
    void poll();
    return () => {
      active = false;
      controller.abort();
      if (timer) clearTimeout(timer);
    };
  }, [checkoutReturn, portalReturn]);
  async function refresh() {
    setRefreshing(true);
    setError("");
    try {
      const next = await requestStatus();
      setCurrent(next);
      if (checkoutReturn && next.subscribed && next.status === "active")
        setPaymentPhase("confirmed");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not refresh billing");
    } finally {
      setRefreshing(false);
    }
  }
  async function submit(
    action: "portal" | "cancel" | "subscribe" | "simulate_trial_expiry",
    target?: { plan: Plan; seats: number },
  ) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/billing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          action === "subscribe"
            ? {
                action,
                plan: target!.plan,
                ...(target!.plan === "scale"
                  ? { capacity: target!.seats }
                  : {}),
              }
            : { action },
        ),
      });
      const result = await response.json();
      if (!response.ok)
        throw new Error(result.error || "Billing request failed");
      if (
        action === "subscribe" &&
        typeof result.url === "string" &&
        result.url.startsWith("/settings/billing")
      ) {
        const next = await requestStatus();
        setCurrent(next);
        setSelection(null);
        setNotice(
          next.plan === target?.plan &&
            next.capacity === target?.seats &&
            next.subscribed
            ? "Your subscription is up to date."
            : "Your request is processing. Your current plan remains in place until confirmation.",
        );
        setBusy(false);
        return;
      }
      window.location.assign(result.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Billing request failed");
      setBusy(false);
    }
  }
  const subscribed = subscriptionIsCurrent(current),
    committed = current.members + current.reserved;
  const selectedPrice = selection
    ? prices.find((p) => p.plan === selection.plan)
    : undefined;
  const currentPrice = prices.find((p) => p.plan === current.plan);
  const currentAmount =
    currentPrice?.amount != null
      ? formatMoney(
          currentPrice.amount *
            (current.plan === "scale" ? (current.capacity ?? 0) : 1),
          currentPrice.currency,
        )
      : null;
  const usagePercent = current.capacity
    ? Math.min(100, Math.round((committed / current.capacity) * 100))
    : 0;
  const currentAction = selection
    ? planAction(current, selection.plan, selection.seats)
    : null;
  const confirming = paymentPhase === "checking";
  return (
    <div className="space-y-6">
      {mock && (
        <p className="rounded-lg border border-border-subtle bg-surface-muted px-4 py-3 text-sm text-text-muted">
          Mock billing: no payments are collected. Changes apply only to this
          test environment.
        </p>
      )}
      {paymentPhase === "confirmed" && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border border-success-border bg-success-bg p-4 text-sm text-success"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">Payment confirmed</p>
            <p>
              Your {current.plan ? planNames[current.plan] : ""} subscription is
              active. Your member capacity is ready to use.
            </p>
          </div>
        </div>
      )}
      {confirming && (
        <div
          role="status"
          className="rounded-xl border border-border-subtle bg-surface-muted p-4 text-sm text-text-muted"
        >
          Confirming your payment with Stripe. This page updates automatically;
          please do not purchase again.
        </div>
      )}
      {paymentPhase === "waiting" && (
        <div
          role="status"
          className="rounded-xl border border-warning-border bg-warning-bg p-4 text-sm text-warning"
        >
          Payment confirmation is taking longer than usual. Use Refresh status
          to check again. Your existing subscription is preserved; do not pay
          twice.
        </div>
      )}
      {checkoutCanceled && paymentPhase === "idle" && (
        <p
          role="status"
          className="rounded-lg bg-surface-muted p-4 text-sm text-text-muted"
        >
          Checkout was canceled. Your subscription has not changed.
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg border border-success-border bg-success-bg p-4 text-sm text-success"
        >
          {notice}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-lg border border-danger/20 bg-danger-bg p-4 text-sm text-danger"
        >
          {error}
        </p>
      )}
      <Card>
        <CardHeader
          action={
            <Button
              variant="ghost"
              size="sm"
              loading={refreshing}
              disabled={busy || confirming}
              onClick={refresh}
              icon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh status
            </Button>
          }
        >
          <span className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-text-muted" />
            Current subscription
          </span>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <h2 className="text-2xl font-semibold tracking-tight text-text">
                  {current.plan
                    ? planNames[current.plan]
                    : "Existing workspace"}
                </h2>
                <Badge
                  tone={
                    current.status === "active"
                      ? "success"
                      : current.status === "trialing"
                        ? "info"
                        : current.status === "legacy"
                          ? "neutral"
                          : "warning"
                  }
                >
                  {statusNames[current.status] ?? current.status}
                </Badge>
                {current.cancelAtPeriodEnd && subscribed && (
                  <Badge tone="warning">Cancellation scheduled</Badge>
                )}
              </div>
              {currentAmount && (
                <p className="text-text">
                  <span className="text-xl font-semibold">{currentAmount}</span>
                  <span className="ml-1 text-sm text-text-muted">
                    /{" "}
                    {periodLabel(
                      currentPrice!.interval,
                      currentPrice!.intervalCount,
                    )}
                    {!subscribed ? " after subscribing" : ""}
                  </span>
                </p>
              )}
              <p className="text-sm text-text-muted">
                {current.capacity === null
                  ? "Legacy workspace access"
                  : `${current.capacity} member seats across your organization`}
              </p>
              {current.periodEnd && (
                <p className="text-sm text-text-muted">
                  {current.status === "trialing"
                    ? "Trial ends"
                    : current.status === "canceled"
                      ? "Subscription ended"
                      : current.cancelAtPeriodEnd
                        ? "Access until"
                        : "Next renewal"}
                  <span className="ml-2 font-medium text-text">
                    {dateLabel(current.periodEnd)}
                  </span>
                </p>
              )}
              {current.status === "trialing" && !current.subscribed && (
                <p className="text-sm text-text-muted">
                  No card is required during your 14-day trial. Subscribing now
                  starts paid billing immediately and ends the trial.
                </p>
              )}
              {current.cancelAtPeriodEnd && subscribed && (
                <p className="text-sm text-warning">
                  Your plan stays available until the end of this paid period.
                  It will not renew. Your members and workspace data will be
                  preserved.
                </p>
              )}
              {current.pendingCapacity !== undefined && (
                <p className="text-sm text-warning">
                  A change to {current.pendingCapacity} seats is awaiting
                  payment. Your current plan remains active until Stripe
                  confirms it.
                </p>
              )}
              {current.subscribed && (
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => submit("portal")}
                >
                  Manage payment methods &amp; invoices
                </Button>
              )}
              {subscribed && !current.cancelAtPeriodEnd && (
                <div>
                  <Button
                    variant="ghost"
                    disabled={busy || refreshing}
                    onClick={() => setReviewCancellation(true)}
                  >
                    Cancel subscription
                  </Button>
                </div>
              )}
              {current.status === "canceled" && (
                <p className="text-sm text-text-muted">
                  This subscription has ended. Members and workspace data are
                  preserved. Choose a plan below to subscribe again.
                </p>
              )}
              {subscribed &&
                !["active", "trialing"].includes(current.status) && (
                  <p className="text-sm text-warning">
                    Resolve the payment issue in the billing portal before
                    changing your package.
                  </p>
                )}
              {allowTrialSimulation &&
                current.requirePaymentAfterTrial &&
                !current.subscribed &&
                current.status === "trialing" && (
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => submit("simulate_trial_expiry")}
                  >
                    Simulate trial expiry
                  </Button>
                )}
            </div>
            <div className="rounded-xl border border-border-subtle bg-surface-muted p-5">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-medium text-text">
                  <Users className="h-4 w-4" />
                  Member usage
                </h3>
                <span className="text-xs text-text-muted">
                  {current.capacity
                    ? `${committed} of ${current.capacity} seats`
                    : `${committed} members and invitations`}
                </span>
              </div>
              {current.capacity !== null && (
                <div
                  role="progressbar"
                  aria-label="Committed member seats"
                  aria-valuemin={0}
                  aria-valuemax={current.capacity}
                  aria-valuenow={Math.min(committed, current.capacity)}
                  className="mb-4 h-2 overflow-hidden rounded-full bg-border-subtle"
                >
                  <div
                    className={
                      committed > current.capacity
                        ? "h-full bg-danger"
                        : "h-full bg-primary"
                    }
                    style={{ width: `${usagePercent}%` }}
                  />
                </div>
              )}
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between">
                  <dt className="text-text-muted">Active members</dt>
                  <dd className="font-medium text-text">{current.members}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-text-muted">Pending invitations</dt>
                  <dd className="font-medium text-text">{current.reserved}</dd>
                </div>
                {current.capacity !== null && (
                  <div className="flex justify-between border-t border-border-subtle pt-3">
                    <dt className="text-text-muted">Available seats</dt>
                    <dd className="font-medium text-text">
                      {Math.max(0, effectiveCapacity(current) - committed)}
                    </dd>
                  </div>
                )}
              </dl>
              {current.capacity !== null && committed > current.capacity && (
                <p className="mt-3 text-xs text-danger">
                  Usage is above purchased capacity. Upgrade or revoke unused
                  invitations before adding members.
                </p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
      <div>
        <h2 className="text-base font-semibold text-text">
          {subscribed ? "Manage your plan" : "Choose your plan"}
        </h2>
        <p className="mt-1 text-sm text-text-muted">
          One subscription covers your entire organization. Owners and pending
          invitations count toward capacity.
        </p>
      </div>
      <div className="grid items-stretch gap-5 md:grid-cols-3">
        {(["starter", "growth", "scale"] as Plan[]).map((plan) => {
          const seats =
            plan === "starter" ? 10 : plan === "growth" ? 30 : capacity;
          const price = prices.find((p) => p.plan === plan),
            action = planAction(current, plan, seats);
          const isCurrent = subscribed && current.plan === plan;
          return (
            <Card
              key={plan}
              className={`flex flex-col ${isCurrent ? "border-primary ring-1 ring-primary/20" : ""}`}
            >
              <CardHeader
                action={
                  isCurrent ? (
                    <Badge
                      tone="primary"
                      icon={<CheckCircle2 className="h-3 w-3" />}
                    >
                      Current plan
                    </Badge>
                  ) : undefined
                }
              >
                {planNames[plan]}
              </CardHeader>
              <CardContent className="flex flex-1 flex-col gap-4">
                <p className="text-sm text-text-muted">
                  {plan === "scale"
                    ? "Flexible capacity, 50-200 members"
                    : `Up to ${seats} members`}
                </p>
                {price?.amount != null ? (
                  <div>
                    <p className="text-xl font-semibold text-text">
                      {formatMoney(price.amount, price.currency)}
                      <span className="ml-1 text-xs font-normal text-text-muted">
                        {plan === "scale" ? "/ seat" : ""} /{" "}
                        {periodLabel(price.interval, price.intervalCount)}
                      </span>
                    </p>
                    {plan === "scale" &&
                      Number.isInteger(seats) &&
                      seats >= 50 &&
                      seats <= 200 && (
                        <p className="mt-1 text-sm text-text-muted">
                          {seats} seats ={" "}
                          {formatMoney(price.amount * seats, price.currency)} /{" "}
                          {periodLabel(price.interval, price.intervalCount)}
                        </p>
                      )}
                  </div>
                ) : (
                  <p className="text-sm text-text-muted">
                    {mock ? "Local simulation" : "Price confirmed at Checkout"}
                  </p>
                )}
                {plan === "scale" && (
                  <label className="text-sm font-medium text-text">
                    Purchased seats
                    <input
                      aria-label="Scale seat capacity"
                      className="mt-2 block w-full rounded-lg border border-border-strong bg-surface p-2 font-normal"
                      type="number"
                      min={50}
                      max={200}
                      step={1}
                      value={capacity}
                      disabled={busy || confirming}
                      onChange={(e) => setCapacity(Number(e.target.value))}
                    />
                  </label>
                )}
                <p className="text-xs leading-relaxed text-text-muted">
                  {plan === "starter"
                    ? "For small teams getting started."
                    : plan === "growth"
                      ? "For growing teams that need more room."
                      : "For larger organizations, with capacity you control."}
                </p>
                <div className="mt-auto space-y-2 pt-2">
                  <Button
                    className="w-full"
                    variant={isCurrent ? "secondary" : "primary"}
                    disabled={busy || confirming || action.disabled}
                    onClick={() => setSelection({ plan, seats })}
                  >
                    {action.label}
                  </Button>
                  <p className="min-h-8 text-xs leading-relaxed text-text-muted">
                    {action.reason}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
      <p className="flex items-start gap-2 text-xs leading-relaxed text-text-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        Payments are handled securely by Stripe. Package changes use prorated
        charges or credits. Cancellation takes effect at period end. Downgrades
        never remove members automatically.
      </p>
      <Dialog
        open={reviewCancellation}
        onClose={() => {
          if (!busy) setReviewCancellation(false);
        }}
        title="Cancel subscription?"
        description="Review what happens before continuing."
        footer={
          <>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setReviewCancellation(false)}
            >
              Keep subscription
            </Button>
            <Button
              variant="destructive"
              loading={busy}
              onClick={() => submit("cancel")}
            >
              {mock ? "Schedule mock cancellation" : "Continue to Stripe"}
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-text-muted">
          <p>
            Your subscription will not renew. Access continues through{" "}
            {current.periodEnd
              ? dateLabel(current.periodEnd)
              : "the end of your current paid period"}
            .
          </p>
          <p>
            Your members and workspace data are preserved. After the
            subscription ends, new invitations and member additions are blocked
            {current.requirePaymentAfterTrial
              ? " and workspace access requires a new subscription"
              : ""}
            .
          </p>
          <p>
            No automatic refund is issued for the remaining period. Outstanding
            invoices remain payable.
          </p>
          <p>
            {mock
              ? "This simulates cancellation locally; no payment is collected."
              : "Stripe asks you to confirm cancellation. Leaving without confirming keeps your subscription unchanged."}
          </p>
        </div>
      </Dialog>
      <Dialog
        open={!!selection}
        onClose={() => {
          if (!busy) setSelection(null);
        }}
        title={
          selection
            ? `${currentAction?.kind === "subscribe" ? "Start" : currentAction?.kind === "upgrade" ? "Confirm upgrade to" : "Confirm change to"} ${planNames[selection.plan]}`
            : "Confirm plan"
        }
        description="Review your package before continuing."
        footer={
          <>
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setSelection(null)}
            >
              Keep current plan
            </Button>
            <Button
              loading={busy}
              disabled={!selection || currentAction?.disabled}
              onClick={() => selection && submit("subscribe", selection)}
            >
              {currentAction?.kind === "subscribe"
                ? "Continue to Stripe Checkout"
                : "Confirm change"}
            </Button>
          </>
        }
      >
        {selection && (
          <div className="space-y-3 text-sm text-text">
            <p className="font-semibold">
              {planNames[selection.plan]} · {selection.seats} member seats
            </p>
            {selectedPrice?.amount != null && (
              <p>
                {formatMoney(
                  selectedPrice.amount *
                    (selection.plan === "scale" ? selection.seats : 1),
                  selectedPrice.currency,
                )}{" "}
                /{" "}
                {periodLabel(
                  selectedPrice.interval,
                  selectedPrice.intervalCount,
                )}
              </p>
            )}
            <p className="text-text-muted">
              {currentAction?.kind === "subscribe"
                ? "Stripe will show the final total before you pay. Your subscription starts after payment is confirmed."
                : "This change takes effect immediately when confirmed. Stripe calculates prorated charges or credits; an amount due may be charged to your saved payment method."}
            </p>
            {current.status === "trialing" && !current.subscribed && (
              <p className="text-warning">
                Continuing now ends your free trial early and starts paid
                billing.
              </p>
            )}
          </div>
        )}
      </Dialog>
    </div>
  );
}
