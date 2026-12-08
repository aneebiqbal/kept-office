// Neon signs its session cookie. The opaque token returned in JSON is not a
// replacement for that signed value. Keep the provider cookie name/value intact.
const SESSION_COOKIE_NAMES = [
  "__Secure-neon-auth.session_token",
  "neon-auth.session_token",
];
export function neonSessionCookie(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 4096 || /[\r\n;]/.test(value))
    return null;
  const separator = value.indexOf("=");
  if (
    separator < 0 ||
    !SESSION_COOKIE_NAMES.includes(value.slice(0, separator)) ||
    !value.slice(separator + 1)
  )
    return null;
  return value;
}
export function captureNeonSessionCookie(headers: Headers): string | null {
  // getSetCookie preserves individual fields (Expires attributes contain commas).
  const values = headers.getSetCookie();
  for (const value of values) {
    const cookie = neonSessionCookie(value.split(";", 1)[0].trim());
    if (cookie) return cookie;
  }
  return null;
}
