export const POST_AUTH_COOKIE = "kept_post_auth_redirect";
export const POST_AUTH_COOKIE_MAX_AGE = 600;

/**
 * Helpers for carrying an invitation (or another internal destination) through
 * sign-in and sign-up redirects without allowing open redirects.
 */

export function internalRedirect(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  if (!value.startsWith("/") || value.startsWith("//")) return null;
  // Browsers normalize backslashes to slashes, so `/\evil.example` would
  // become a protocol-relative URL. Control characters are never valid here.
  if (value.includes("\\") || /[\u0000-\u001f]/.test(value)) return null;
  return value;
}

export function inviteTokenFromPath(
  path: string | null | undefined,
): string | null {
  const safe = internalRedirect(path);
  if (!safe || !safe.startsWith("/invite/")) return null;
  const token = safe.slice("/invite/".length).split(/[?#]/)[0];
  return token && !token.includes("/") ? token : null;
}

export function signupHrefForRedirect(redirect: string): string {
  const token = inviteTokenFromPath(redirect);
  if (token) return `/signup?invite=${encodeURIComponent(token)}`;
  if (redirect !== "/projects")
    return `/signup?redirect=${encodeURIComponent(redirect)}`;
  return "/signup";
}

export function googleHrefForRedirect(redirect: string): string {
  const token = inviteTokenFromPath(redirect);
  if (token) return `/api/auth/google?invite=${encodeURIComponent(token)}`;
  const safe = internalRedirect(redirect);
  return safe && safe !== "/projects"
    ? `/api/auth/google?redirect=${encodeURIComponent(safe)}`
    : "/api/auth/google";
}
export function postAuthPath(
  redirect: string | null | undefined,
  hasOrg: boolean,
): string {
  const safe = internalRedirect(redirect);
  if (
    safe?.startsWith("/auth/accept-invitation?") ||
    safe?.startsWith("/invite/")
  )
    return safe;
  return hasOrg ? "/overview" : (safe ?? "/onboarding");
}
