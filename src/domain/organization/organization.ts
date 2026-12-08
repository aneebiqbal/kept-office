import type { OrganizationRole } from "../types";

export interface Organization {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  trialStartedAt: Date | null;
  trialEndsAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewOrganization {
  name: string;
  slug: string;
  timezone: string;
  trialStartedAt?: Date | null;
  trialEndsAt?: Date | null;
}

export interface Person {
  id: string;
  orgId: string | null;
  authUserId: string | null;
  name: string;
  email: string;
  role: OrganizationRole;
  avatarUrl: string | null;
  communicationProfile: Record<string, unknown>;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewPerson {
  orgId: string | null;
  authUserId?: string | null;
  name: string;
  email: string;
  role: OrganizationRole;
  avatarUrl?: string | null;
  communicationProfile?: Record<string, unknown>;
}
