import { getEnv } from "@/lib/env";
import { isMockAuthAllowed, neonAuthBase } from "./provider";
import { neonSessionCookie } from "./neon-session-cookie";
import { decodeSessionCookie, type SessionUser } from "./session";
/** Resolve identity from provider-verified tokens, never the cookie's user fields. */
export async function verifiedSessionIdentity(
  cookie: string | null | undefined,
): Promise<SessionUser | null> {
  if (!cookie) return null;
  const env = getEnv();
  if (env.AUTH_PROVIDER === "mock") {
    if (!isMockAuthAllowed()) return null;
    return decodeSessionCookie(cookie);
  }
  try {
    const data = JSON.parse(Buffer.from(cookie, "base64").toString("utf8"));
    if (
      typeof data.token !== "string" ||
      !data.token ||
      /[\r\n;]/.test(data.token)
    )
      return null;
    const providerCookie = neonSessionCookie(data.providerCookie);
    const base = neonAuthBase();
    if (!base) return null;
    const origin = new URL(
      env.BILLING_BASE_URL || env.NEXT_PUBLIC_SITE_URL || base,
    ).origin;
    const response = await fetch(`${base}/get-session`, {
      headers: {
        Authorization: `Bearer ${data.token}`,
        // For legacy Kept cookies, the bearer token may be accepted upstream;
        // freshly signed-in sessions preserve the signed provider cookie exactly.
        ...(providerCookie ? { Cookie: providerCookie } : {}),
        Origin: origin,
        "x-neon-auth-middleware": "true",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return null;
    const session = await response.json();
    if (
      !session?.user?.id ||
      !session?.session?.expiresAt ||
      !Number.isFinite(new Date(session.session.expiresAt).getTime()) ||
      new Date(session.session.expiresAt).getTime() <= Date.now()
    )
      return null;
    return {
      id: session.user.id,
      email: session.user.email ?? "",
      name: session.user.name ?? "",
    };
  } catch {
    return null;
  }
}
