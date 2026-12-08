import { parse } from "dotenv";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { delimiter, join } from "node:path";
const local = parse(readFileSync(".env.local"));
if (!/^(sk|rk)_test_/.test(local.STRIPE_SECRET_KEY || ""))
  throw new Error("Local webhook forwarding requires a Stripe sandbox key");
const events =
  "checkout.session.completed,checkout.session.async_payment_succeeded,customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed,customer.subscription.pending_update_applied,customer.subscription.pending_update_expired,invoice.paid,invoice.payment_failed,invoice.payment_action_required,invoice.marked_uncollectible,invoice.voided,invoice.finalization_failed";
const args = [
  "listen",
  "--latest",
  "--events",
  events,
  "--forward-to",
  "http://localhost:3000/api/webhooks/stripe",
];
// Run the native executable or npm's Node shim directly; no shell or key arguments.
let command = "stripe";
let cliArgs = args;
if (process.platform === "win32") {
  const directories = (process.env.PATH || "").split(delimiter).filter(Boolean);
  const executable = directories
    .map((dir) => join(dir, "stripe.exe"))
    .find(existsSync);
  const shim = directories
    .map((dir) => join(dir, "node_modules", "@stripe", "cli", "bin", "shim.js"))
    .find(existsSync);
  if (executable) command = executable;
  else if (shim) {
    command = process.execPath;
    cliArgs = [shim, ...args];
  } else
    throw new Error(
      "Install the official Stripe CLI executable or npm @stripe/cli first",
    );
}
const child = spawn(command, cliArgs, {
  windowsHide: true,
  env: {
    ...process.env,
    STRIPE_API_KEY: local.STRIPE_SECRET_KEY,
    STRIPE_DEVICE_NAME: "Kept-staging-local",
  },
});
const redact = (value: string) =>
  value
    .replace(/(?:sk|rk)_(?:test|live)_[A-Za-z0-9]+/g, "[key redacted]")
    .replace(/whsec_[A-Za-z0-9]+/g, "[webhook secret saved locally]");
function listen(stream: NodeJS.ReadableStream) {
  let buffer = "";
  stream.on("data", (chunk: Buffer) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || "";
    for (const line of lines) {
      const secret = line.match(/whsec_[A-Za-z0-9]+/);
      if (secret) {
        const current = parse(readFileSync(".env.local"));
        if (current.STRIPE_WEBHOOK_SECRET !== secret[0]) {
          current.STRIPE_WEBHOOK_SECRET = secret[0];
          writeFileSync(
            ".env.local",
            Object.entries(current)
              .map(([k, v]) => `${k}=${v}`)
              .join("\n") + "\n",
            { mode: 0o600 },
          );
        }
      }
      console.log(redact(line));
    }
  });
}
listen(child.stdout!);
listen(child.stderr!);
child.on("error", (error) => {
  console.error(redact(error.message));
  process.exitCode = 1;
});
child.on("close", (code) => {
  process.exitCode = code || 0;
});
process.on("SIGINT", () => child.kill("SIGINT"));
process.on("SIGTERM", () => child.kill("SIGTERM"));
