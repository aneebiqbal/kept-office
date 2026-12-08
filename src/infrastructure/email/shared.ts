import { SITE_URL } from "@/lib/site-url";

/** Retain local mock links and previously issued invitations. Neon owns real email delivery. */
export function buildInviteUrl(token: string): string {
  return `${SITE_URL.replace(/\/+$/, "")}/invite/${encodeURIComponent(token)}`;
}
