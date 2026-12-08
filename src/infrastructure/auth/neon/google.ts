import { NextResponse } from "next/server";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { getAuthDb } from "@/infrastructure/db";
import { SITE_URL } from "@/lib/site-url";
import {
  internalRedirect,
  POST_AUTH_COOKIE,
  POST_AUTH_COOKIE_MAX_AGE,
  postAuthPath,
} from "@/lib/auth/redirects";
import { neonAuthBase } from "@/lib/auth/provider";
import { provisionPerson } from "./provision-person";
import { captureNeonCookie } from "./session-cookie";

// Neon's documented middleware challenge/verifier exchange. Native verifies
// the browser-bound challenge; callback URL identity fields are never trusted.
// https://github.com/neondatabase/neon-js/blob/main/packages/auth/src/server/middleware/oauth.ts
const challenges = [
  "__Secure-neon-auth.session_challenge",
  "__Secure-neon-auth.session_challange",
];
const verifierParam = "neon_auth_session_verifier";
function authBase() {
  // Provider selection is enforced centrally: null unless Neon is selected and
  // configured. Mock mode can never reach Neon here.
  const base = neonAuthBase();
  if (!base) throw Error("Auth not configured");
  const url = new URL(base);
  if (url.protocol !== "https:" || url.username || url.password)
    throw Error("Auth not configured");
  return base;
}
function challengePairs(headers: Headers, setCookie = false) {
  const values = setCookie
    ? headers.getSetCookie().map((value) => value.split(";", 1)[0])
    : (headers.get("cookie") ?? "").split(";");
  return values
    .map((value) => value.trim())
    .filter((value) => {
      const at = value.indexOf("=");
      return (
        at > 0 &&
        challenges.includes(value.slice(0, at)) &&
        value.slice(at + 1).length > 0 &&
        value.length <= 4096 &&
        !/[\r\n]/.test(value)
      );
    });
}
function redirectPath(request: Request) {
  const url = new URL(request.url);
  const invite = url.searchParams.get("invite");
  return invite && /^[a-f0-9]{64}$/.test(invite)
    ? `/invite/${invite}`
    : internalRedirect(url.searchParams.get("redirect"));
}
function storedDestination(request: Request) {
  const raw = (request.headers.get("cookie") ?? "")
    .split(";")
    .map((value) => value.trim())
    .find((value) => value.startsWith(`${POST_AUTH_COOKIE}=`))
    ?.slice(POST_AUTH_COOKIE.length + 1);
  try {
    return raw ? internalRedirect(decodeURIComponent(raw)) : null;
  } catch {
    return null;
  }
}
function finish(response: NextResponse) {
  response.cookies.set(POST_AUTH_COOKIE, "", { path: "/", maxAge: 0 });
  for (const name of challenges)
    response.headers.append(
      "Set-Cookie",
      `${name}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`,
    );
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
export async function startGoogle(request: Request) {
  try {
    if (new URL(request.url).origin !== new URL(SITE_URL).origin)
      return NextResponse.json(
        { error: "Unsupported application address" },
        { status: 400 },
      );
    const base = authBase();
    const callback = new URL("/api/auth/google/callback", SITE_URL).href;
    const upstream = await fetch(`${base}/sign-in/social`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: new URL(SITE_URL).origin,
        "x-neon-auth-middleware": "true",
      },
      body: JSON.stringify({
        provider: "google",
        callbackURL: callback,
        newUserCallbackURL: callback,
        errorCallbackURL: callback,
        disableRedirect: true,
      }),
      cache: "no-store",
      redirect: "manual",
      signal: AbortSignal.timeout(15000),
    });
    if (!upstream.ok) throw Error("Provider unavailable");
    const data = z
      .object({ url: z.string().url() })
      .parse(await upstream.json());
    const destination = new URL(data.url);
    if (
      destination.protocol !== "https:" ||
      destination.username ||
      destination.password
    )
      throw Error("Unsupported provider redirect");
    const challenge = challengePairs(upstream.headers, true);
    if (!challenge.length) throw Error("Missing provider challenge");
    const response = NextResponse.redirect(destination);
    const path = redirectPath(request);
    response.cookies.set(POST_AUTH_COOKIE, path ?? "", {
      path: "/",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: path ? POST_AUTH_COOKIE_MAX_AGE : 0,
    });
    for (const pair of challenge)
      response.headers.append(
        "Set-Cookie",
        `${pair}; Path=/; Max-Age=600; HttpOnly; Secure; SameSite=Lax`,
      );
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
    return response;
  } catch {
    const login = new URL("/login", SITE_URL);
    login.searchParams.set("error", "google_auth_failed");
    const path = redirectPath(request);
    if (path) login.searchParams.set("redirect", path);
    return finish(NextResponse.redirect(login));
  }
}
export async function completeGoogle(request: Request) {
  try {
    const url = new URL(request.url);
    if (url.origin !== new URL(SITE_URL).origin)
      throw Error("Unsupported callback address");
    const verifier = url.searchParams.get(verifierParam);
    const challenge = challengePairs(request.headers);
    if (
      !verifier ||
      verifier.length > 8192 ||
      /[\r\n]/.test(verifier) ||
      !challenge.length
    )
      throw Error("Invalid callback");
    const exchange = new URL(`${authBase()}/get-session`);
    exchange.searchParams.set(verifierParam, verifier);
    const upstream = await fetch(exchange, {
      headers: {
        Cookie: challenge.join("; "),
        Origin: new URL(SITE_URL).origin,
        "x-neon-auth-middleware": "true",
      },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    if (!upstream.ok) throw Error("Invalid callback");
    const providerCookie = captureNeonCookie(upstream.headers);
    const data = z
      .object({
        user: z.object({
          id: z.string().min(1),
          email: z.string().email(),
          name: z.string().optional(),
        }),
        session: z.object({
          token: z.string().min(1),
          expiresAt: z.coerce.date(),
        }),
      })
      .parse(await upstream.json());
    if (!providerCookie || data.session.expiresAt.getTime() <= Date.now())
      throw Error("Invalid session");
    // Reuse the same provider-verified provisioning path as email/password
    // sign-in. `upsert_person()` does not exist in the database; provisioning
    // is done in application code under the owner connection.
    await provisionPerson({
      id: data.user.id,
      email: data.user.email,
      name: data.user.name || data.user.email.split("@")[0],
    });
    const rows = await getAuthDb().execute(
      sql`select * from get_auth_user(${data.user.id})`,
    );
    const path = storedDestination(request);
    const response = NextResponse.redirect(
      new URL(postAuthPath(path, !!rows[0]?.org_id), SITE_URL),
    );
    response.cookies.set(
      "kept_session",
      Buffer.from(
        JSON.stringify({
          token: data.session.token,
          providerCookie,
          user: data.user,
        }),
      ).toString("base64"),
      {
        path: "/",
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: Math.min(
          604800,
          Math.floor((data.session.expiresAt.getTime() - Date.now()) / 1000),
        ),
      },
    );
    return finish(response);
  } catch {
    const login = new URL("/login?error=google_auth_failed", SITE_URL);
    const path = storedDestination(request);
    if (path) login.searchParams.set("redirect", path);
    return finish(NextResponse.redirect(login));
  }
}
