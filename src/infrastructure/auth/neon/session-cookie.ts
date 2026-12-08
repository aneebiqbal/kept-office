const names = ["__Secure-neon-auth.session_token", "neon-auth.session_token"];
export function signedNeonCookie(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 4096 || /[\r\n;]/.test(value))
    return null;
  const separator = value.indexOf("=");
  return separator > 0 &&
    names.includes(value.slice(0, separator)) &&
    value.slice(separator + 1)
    ? value
    : null;
}
export function captureNeonCookie(headers: Headers): string | null {
  for (const value of headers.getSetCookie()) {
    const cookie = signedNeonCookie(value.split(";", 1)[0].trim());
    if (cookie) return cookie;
  }
  return null;
}
