export interface OrganizationInvite {
  id: string;
  orgId: string;
  email: string;
  role: string;
  teamId: string | null;
  tokenHash: string;
  invitedBy: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
}

export interface NewOrganizationInvite {
  orgId: string;
  email: string;
  role: string;
  teamId?: string | null;
  tokenHash: string;
  invitedBy: string;
  expiresAt: Date;
}
