import { z } from "zod";
import { SITE_URL } from "@/lib/site-url";
import { neonAuthBase } from "@/lib/auth/provider";
import {
  signedNeonCookie,
  captureNeonCookie,
} from "@/infrastructure/auth/neon/session-cookie";
import {
  NeonInviteError,
  type NeonInvitation,
  type NeonOrganization,
  type NeonUser,
} from "@/domain/invites/neon";
// Only documented, non-sensitive codes may cross the provider boundary.
const providerErrorCodes = new Set([
  "EMAIL_NOT_VERIFIED",
  "EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION",
  "EMAIL_VERIFICATION_REQUIRED_BEFORE_ACCEPTING_OR_REJECTING_INVITATION",
  "INVALID_ORIGIN",
  "MISSING_OR_NULL_ORIGIN",
  "INVALID_SESSION",
  "SESSION_EXPIRED",
  "UNAUTHORIZED",
  "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION",
  "YOU_ARE_NOT_ALLOWED_TO_INVITE_USERS_TO_THIS_ORGANIZATION",
  "YOU_ARE_NOT_ALLOWED_TO_CANCEL_THIS_INVITATION",
  "USER_IS_NOT_A_MEMBER_OF_THE_ORGANIZATION",
  "INVITER_IS_NO_LONGER_A_MEMBER_OF_THE_ORGANIZATION",
  "INVITATION_NOT_FOUND",
  "ORGANIZATION_NOT_FOUND",
  "ORGANIZATION_MEMBERSHIP_LIMIT_REACHED",
]);
async function providerErrorCode(
  response: Response,
): Promise<string | undefined> {
  try {
    const value = await response.json();
    const code = value?.code ?? value?.error?.code;
    return typeof code === "string" && providerErrorCodes.has(code)
      ? code
      : undefined;
  } catch {
    return undefined;
  }
}
const identifier = z.string().min(1).max(200);
const userSchema = z.object({
  id: identifier,
  email: z.string().email(),
  name: z.string().optional(),
  emailVerified: z.boolean().optional(),
});
const organizationSchema = z.object({
  id: identifier,
  name: z.string(),
  slug: z.string(),
  metadata: z.unknown().optional(),
  members: z
    .array(
      z.object({
        id: identifier.optional(),
        userId: identifier,
        role: z.string(),
      }),
    )
    .optional(),
});
const invitationSchema = z.object({
  id: identifier,
  organizationId: identifier,
  email: z.string().email(),
  role: z.string(),
  status: z.string(),
  inviterId: identifier,
  expiresAt: z.coerce.date(),
});
export interface NeonInvitationProvider {
  readonly authBase: string;
  user(): Promise<NeonUser>;
  organizations(): Promise<NeonOrganization[]>;
  createOrganization(
    name: string,
    slug: string,
    orgId: string,
  ): Promise<NeonOrganization>;
  organization(id: string): Promise<NeonOrganization>;
  invitations(orgId: string): Promise<NeonInvitation[]>;
  invite(orgId: string, email: string, role: string): Promise<NeonInvitation>;
  invitation(id: string): Promise<NeonInvitation>;
  accept(id: string): Promise<void>;
  sendEmailConfirmation(): Promise<void>;
  confirmEmail(code: string): Promise<void>;
  cancel(id: string): Promise<void>;
  promote(orgId: string, memberId: string): Promise<void>;
}
function checked<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw new NeonInviteError(
      "Neon returned an unsupported response. Retry to synchronize the invitation.",
      503,
      true,
    );
  return parsed.data;
}
export class NeonInvitationClient implements NeonInvitationProvider {
  readonly authBase: string;
  private cookie: string;
  private token: string;
  private identity?: Promise<NeonUser>;
  private confirmedSession: string | null = null;
  sessionUpdate() {
    return this.confirmedSession;
  }
  constructor(
    session: string | null,
    private transport: typeof fetch = fetch,
  ) {
    const base = neonAuthBase();
    if (!base)
      throw new NeonInviteError(
        "Neon invitations require Neon authentication",
        503,
      );
    if (!base.startsWith("https://"))
      throw new NeonInviteError("Neon Auth must use HTTPS", 503);
    this.authBase = base;
    let parsed;
    try {
      parsed = JSON.parse(
        Buffer.from(session || "", "base64").toString("utf8"),
      );
    } catch {
      throw new NeonInviteError("Sign in again to use Neon invitations", 401);
    }
    const cookie = signedNeonCookie(parsed.providerCookie);
    if (
      !cookie ||
      typeof parsed.token !== "string" ||
      !parsed.token ||
      /[\r\n]/.test(parsed.token)
    )
      throw new NeonInviteError("Sign in again to use Neon invitations", 401);
    this.cookie = cookie;
    this.token = parsed.token;
  }
  private async request(
    path: string,
    body?: unknown,
    onHeaders?: (headers: Headers) => void,
  ): Promise<unknown> {
    let response: Response;
    try {
      response = await this.transport(`${this.authBase}${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: this.cookie,
          Authorization: `Bearer ${this.token}`,
          Origin: new URL(SITE_URL).origin,
          "x-neon-auth-middleware": "true",
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new NeonInviteError(
        "Neon did not confirm the request. Retry to check its status.",
        503,
        true,
      );
    }
    if (!response.ok) {
      const code = await providerErrorCode(response);
      // Never log provider bodies, query strings, recipient details or credentials.
      console.warn(
        "[neon-invitations] provider request rejected " +
          JSON.stringify({
            operation: path.split("?", 1)[0],
            status: response.status,
            code: code ?? "UNRECOGNIZED_PROVIDER_ERROR",
          }),
      );
      if (
        response.status === 403 &&
        code &&
        [
          "EMAIL_NOT_VERIFIED",
          "EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION",
          "EMAIL_VERIFICATION_REQUIRED_BEFORE_ACCEPTING_OR_REJECTING_INVITATION",
        ].includes(code)
      )
        throw new NeonInviteError(
          "Neon requires a verified email for this invitation. Ask your workspace administrator to resolve the sign-in configuration.",
          403,
          false,
          code,
        );
      if (
        response.status === 403 &&
        ["INVALID_ORIGIN", "MISSING_OR_NULL_ORIGIN"].includes(code ?? "")
      )
        throw new NeonInviteError(
          "Neon does not allow this application address. Ask your workspace administrator to check its trusted domains.",
          403,
          false,
          code,
        );
      if (
        response.status === 403 &&
        code === "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION"
      )
        throw new NeonInviteError(
          "Sign in with the email address that received this invitation.",
          403,
          false,
          code,
        );
      if (response.status === 401)
        throw new NeonInviteError("Sign in again to use Neon invitations", 401);
      if (response.status === 403)
        throw new NeonInviteError(
          "Neon did not allow this invitation action. Contact your organization administrator.",
          403,
          false,
          code ?? "NEON_FORBIDDEN",
        );
      if (response.status === 429)
        throw new NeonInviteError(
          "Neon email rate limit reached. Please try again later.",
          429,
          true,
        );
      if (response.status === 409)
        throw new NeonInviteError(
          "A Neon invitation or organization already exists. Retry to synchronize it.",
          409,
          true,
        );
      throw new NeonInviteError(
        "Neon could not complete the invitation. Check that Organizations and Send Invitation Email are enabled.",
        response.status >= 500 ? 503 : 400,
        response.status >= 500,
      );
    }
    onHeaders?.(response.headers);
    try {
      return await response.json();
    } catch {
      throw new NeonInviteError(
        "Neon returned an invalid response. Retry to synchronize the invitation.",
        503,
        true,
      );
    }
  }
  user() {
    return (this.identity ??= this.request("/get-session").then((value) => {
      const result = checked(
        z.object({
          user: userSchema,
          session: z.object({ expiresAt: z.coerce.date() }),
        }),
        value,
      );
      if (result.session.expiresAt.getTime() <= Date.now())
        throw new NeonInviteError("Your session expired. Sign in again.", 401);
      return {
        id: result.user.id,
        email: result.user.email.toLowerCase(),
        name: result.user.name ?? "",
        emailVerified: result.user.emailVerified === true,
      };
    }));
  }
  async sendEmailConfirmation() {
    const user = await this.user();
    await this.request("/email-otp/send-verification-otp", {
      email: user.email,
      type: "email-verification",
    });
  }
  async confirmEmail(code: string) {
    const previous = await this.user();
    let cookie: string | null = null;
    let raw: unknown;
    try {
      raw = await this.request(
        "/email-otp/verify-email",
        {
          email: previous.email,
          otp: code,
        },
        (headers) => {
          cookie = captureNeonCookie(headers);
        },
      );
    } catch (error) {
      if (error instanceof NeonInviteError && error.status === 400)
        throw new NeonInviteError(
          "That confirmation code is invalid or expired. Request a new code.",
          400,
        );
      throw error;
    }
    const result = checked(
      z.object({
        status: z.literal(true),
        token: z.string().min(1).nullable().optional(),
        user: userSchema.optional(),
      }),
      raw,
    );
    if (
      result.user &&
      (result.user.id !== previous.id ||
        result.user.email.toLowerCase() !== previous.email)
    )
      throw new NeonInviteError(
        "The account changed during confirmation. Sign in again.",
        401,
      );
    // Adopt only a provider-signed cookie; never manufacture a session or a verified flag.
    if (cookie) {
      this.cookie = cookie;
      if (result.token) this.token = result.token;
    }
    this.identity = undefined;
    const verified = await this.user();
    if (
      verified.id !== previous.id ||
      verified.email !== previous.email ||
      !verified.emailVerified
    )
      throw new NeonInviteError(
        "Neon has not confirmed this email yet. Please try again.",
        503,
        true,
      );
    this.confirmedSession = Buffer.from(
      JSON.stringify({
        token: this.token,
        providerCookie: this.cookie,
        user: verified,
      }),
    ).toString("base64");
  }
  async organizations() {
    return checked(
      z.array(organizationSchema),
      await this.request("/organization/list"),
    );
  }
  async createOrganization(name: string, slug: string, orgId: string) {
    return checked(
      organizationSchema,
      await this.request("/organization/create", {
        name,
        slug,
        metadata: { keptOrgId: orgId },
        keepCurrentActiveOrganization: true,
      }),
    );
  }
  async organization(id: string) {
    return checked(
      organizationSchema,
      await this.request(
        `/organization/get-full-organization?organizationId=${encodeURIComponent(id)}&membersLimit=1000`,
      ),
    );
  }
  async invitations(orgId: string) {
    return checked(
      z.array(invitationSchema),
      await this.request(
        `/organization/list-invitations?organizationId=${encodeURIComponent(orgId)}`,
      ),
    );
  }
  async invite(organizationId: string, email: string, role: string) {
    return checked(
      invitationSchema,
      await this.request("/organization/invite-member", {
        organizationId,
        email,
        role,
        resend: false,
      }),
    );
  }
  async invitation(id: string) {
    identifier.parse(id);
    return checked(
      invitationSchema,
      await this.request(
        `/organization/get-invitation?id=${encodeURIComponent(id)}`,
      ),
    );
  }
  async accept(invitationId: string) {
    await this.request("/organization/accept-invitation", { invitationId });
  }
  async promote(organizationId: string, memberId: string) {
    await this.request("/organization/update-member-role", {
      organizationId,
      memberId,
      role: "admin",
    });
  }
  async cancel(invitationId: string) {
    await this.request("/organization/cancel-invitation", { invitationId });
  }
}
