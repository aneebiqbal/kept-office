import { config } from "dotenv";
import { getEnv } from "../src/lib/env";
config({ path: ".env", quiet: true });
config({ path: ".env.local", override: true, quiet: true });
try {
  const env = getEnv();
  console.log(
    `Billing provider: ${env.BILLING_PROVIDER}. Data: ${env.APP_DATA_MODE}. Auth: ${env.AUTH_PROVIDER}.`,
  );
  const required = [
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "STRIPE_PRICE_STARTER",
    "STRIPE_PRICE_GROWTH",
    "STRIPE_PRICE_SCALE",
    "STRIPE_PORTAL_CONFIGURATION",
  ] as const;
  const missing = required.filter((key) => !env[key]);
  if (env.BILLING_PROVIDER === "mock")
    console.log(
      "Mock billing is active; no payments are collected. Configure .env.local using config/stripe-test.env.example to enable Stripe testing.",
    );
  if (missing.length) console.log(`Not configured: ${missing.join(", ")}`);
  if (env.BILLING_PROVIDER === "stripe")
    console.log(
      "Stripe configuration shape is valid. No Stripe requests or database connections were made; database migration and webhook delivery still need verification.",
    );
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Invalid billing configuration",
  );
  process.exitCode = 1;
}
