import { z } from "zod";
import { INVITABLE_ROLES } from "@/domain/types";
export class NeonInviteError extends Error {
  constructor(
    message: string,
    readonly status = 400,
    readonly uncertain = false,
    readonly code?: string,
  ) {
    super(message);
  }
}
export const neonInviteInput = z
  .object({
    email: z
      .string()
      .trim()
      .email()
      .max(320)
      .transform((v) => v.toLowerCase()),
    role: z.enum(INVITABLE_ROLES).default("developer"),
    teamId: z.string().uuid().nullable().optional(),
  })
  .strict();
export interface NeonUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
}
export interface NeonActor extends NeonUser {
  personId: string;
  orgId: string;
  role: string;
  active: boolean;
}
export interface NeonOrganization {
  id: string;
  name: string;
  slug: string;
  metadata?: unknown;
  members?: Array<{ id?: string; userId: string; role: string }>;
}
export interface NeonInvitation {
  id: string;
  organizationId: string;
  email: string;
  role: string;
  status: string;
  inviterId: string;
  expiresAt: Date;
}
export interface NeonOrganizationLink {
  orgId: string;
  authBase: string;
  neonOrgId: string;
}
export interface NeonInvitationLink {
  id: string;
  orgId: string;
  authBase: string;
  inviteId: string | null;
  targetPersonId: string | null;
  purpose: "member" | "admin_access";
  email: string;
  role: string;
  teamId: string | null;
  createdBy: string;
  inviterAuthId: string;
  neonInvitationId: string | null;
  state: "preparing" | "sent" | "accepted" | "revoked" | "failed";
  expiresAt: Date;
  inviteAcceptedAt?: Date | null;
  inviteRevokedAt?: Date | null;
}
export const nativeRole = (role: string) =>
  ["owner", "ceo", "admin", "manager"].includes(role) ? "admin" : "member";
export const adminRole = (role: string) =>
  ["owner", "ceo", "admin", "manager"].includes(role);
export function assertLinkedInvitation(
  link: NeonInvitationLink,
  org: NeonOrganizationLink,
  invitation: NeonInvitation,
) {
  if (
    invitation.organizationId !== org.neonOrgId ||
    invitation.email.toLowerCase() !== link.email ||
    invitation.role !== nativeRole(link.role) ||
    invitation.inviterId !== link.inviterAuthId
  )
    throw new NeonInviteError("Invitation ownership mismatch", 403);
}
