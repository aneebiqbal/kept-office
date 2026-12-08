/**
 * Canonical site URL resolution.
 *
 * Priority:
 *  1. NEXT_PUBLIC_SITE_URL — explicit override (set this when a custom
 *     domain goes live and you want to pin it).
 *  2. VERCEL_PROJECT_PRODUCTION_URL — provided by Vercel on production
 *     builds; automatically follows the production domain, including
 *     custom domains assigned in the Vercel dashboard.
 *  3. Fallback — the current Vercel app URL.
 *
 * Values are scheme-less hostnames when they come from Vercel.
 */
function resolveSiteUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL;
  if (explicit) return explicit.startsWith("http") ? explicit : `https://${explicit}`;

  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  if (vercel) return `https://${vercel}`;

  return "https://kept.bpulse.dev";
}

export const SITE_URL = resolveSiteUrl();
