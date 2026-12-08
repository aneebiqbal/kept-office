import { NextResponse } from "next/server";
import { getEnv } from "@/lib/env";
import {
  stripeClient,
  eventSubscription,
} from "@/infrastructure/billing/stripe";
import { billingService } from "@/infrastructure/billing";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (getEnv().BILLING_PROVIDER !== "stripe")
    return NextResponse.json({ error: "Stripe disabled" }, { status: 503 });
  let event;
  try {
    event = stripeClient().webhooks.constructEvent(
      await request.text(),
      request.headers.get("stripe-signature") ?? "",
      getEnv().STRIPE_WEBHOOK_SECRET!,
    );
  } catch {
    return NextResponse.json(
      { error: "Invalid webhook signature" },
      { status: 400 },
    );
  }
  try {
    const target = eventSubscription(event);
    if (target)
      await billingService().reconcile(
        event.id,
        target.customer,
        target.subscription,
      );
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Stripe reconciliation failed", event.id, error);
    return NextResponse.json(
      { error: "Retry reconciliation" },
      { status: 500 },
    );
  }
}
