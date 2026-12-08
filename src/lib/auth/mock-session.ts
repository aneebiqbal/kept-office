import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Mock authentication is a development/QA convenience. Its session cookie is
 * self-contained, so it must be authenticated: the payload is signed with a
 * server-side secret and the signature is verified before the identity is
 * trusted. An attacker cannot mint a cookie for another person without the
 * secret.
 */

export interface MockSessionUser {
  id: string;
  email: string;
  name: string;
}

/**
 * Server-only signing key. `MOCK_AUTH_SECRET` is preferred; the owner
 * connection string is a fallback so existing dev/QA environments keep
 * working without new configuration. It is never exposed to the client.
 */
function mockSecret(): string {
  return (
    process.env.MOCK_AUTH_SECRET ??
    process.env.DATABASE_URL_OWNER ??
    process.env.DATABASE_URL_UNPOOLED ??
    ""
  );
}

export function isMockSessionConfigured(): boolean {
  return mockSecret().length > 0;
}

export function signMockSession(user: MockSessionUser): string | null {
  const secret = mockSecret();
  if (!secret) return null;
  const payload = Buffer.from(JSON.stringify({ user })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyMockSession(
  cookieValue: string | null | undefined,
): MockSessionUser | null {
  if (!cookieValue) return null;
  const secret = mockSecret();
  if (!secret) return null;

  const separator = cookieValue.lastIndexOf(".");
  if (separator <= 0) return null;
  const payload = cookieValue.slice(0, separator);
  const signature = cookieValue.slice(separator + 1);
  if (!payload || !signature) return null;

  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  const receivedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    receivedBuffer.length !== expectedBuffer.length ||
    !timingSafeEqual(receivedBuffer, expectedBuffer)
  ) {
    return null;
  }

  try {
    const decoded = Buffer.from(payload, "base64url").toString("utf-8");
    const session = JSON.parse(decoded);
    if (!session?.user?.id) return null;
    return {
      id: session.user.id,
      email: session.user.email ?? "",
      name: session.user.name ?? "",
    };
  } catch {
    return null;
  }
}
