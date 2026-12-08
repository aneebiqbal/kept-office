import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import { INVITABLE_ROLES } from "@/domain/types";
import { randomBytes, createHash } from "crypto";

export async function GET() {
  if (process.env.APP_DATA_MODE === "postgres")
    return (
      await import("@/infrastructure/invitations/neon-handlers")
    ).listNeonInvites();
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!can(authUser.person, "members:invite")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const invites = await container.repositories.invites.getByOrgId(orgId);
      return NextResponse.json({
        invites: invites.map((i) => ({
          id: i.id,
          email: i.email,
          role: i.role,
          teamId: i.teamId,
          invitedBy: i.invitedBy,
          expiresAt: i.expiresAt.toISOString(),
          acceptedAt: i.acceptedAt?.toISOString() ?? null,
          revokedAt: i.revokedAt?.toISOString() ?? null,
          createdAt: i.createdAt.toISOString(),
          status: i.acceptedAt ? "accepted" : i.revokedAt ? "revoked" : i.expiresAt < new Date() ? "expired" : "pending",
        })),
      });
    } catch {
      return NextResponse.json({ error: "Failed to fetch invites" }, { status: 500 });
    }
  });
}

export async function POST(request: Request) {
  if (process.env.APP_DATA_MODE === "postgres")
    return (
      await import("@/infrastructure/invitations/neon-handlers")
    ).sendNeonInvite(request);
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!can(authUser.person, "members:invite")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const body = await request.json();
      const { email, role, teamId } = body;

      if (!email?.trim()) {
        return NextResponse.json({ error: "Email is required" }, { status: 400 });
      }

      const normalizedEmail = email.trim().toLowerCase();

      // Validate role
      const validRoles: readonly string[] = INVITABLE_ROLES;
      if (role && !validRoles.includes(role)) {
        return NextResponse.json(
          { error: `Invalid role. Use one of: ${validRoles.join(", ")}` },
          { status: 400 },
        );
      }
      const inviteRole = role || "developer";

      // Check if person already exists in org
      const existingPerson = await container.repositories.people.getByEmail(normalizedEmail);
      if (existingPerson && existingPerson.orgId === orgId) {
        return NextResponse.json({ error: "This person is already in the organization" }, { status: 409 });
      }

      // Check for existing pending invite
      const pendingInvites = await container.repositories.invites.getPendingByEmail(normalizedEmail);
      const existingPending = pendingInvites.find((i) => i.orgId === orgId && i.expiresAt > new Date());
      if (existingPending) {
        return NextResponse.json({ error: "An invite has already been sent to this email" }, { status: 409 });
      }

      if (teamId) {
        const team = await container.repositories.teams.getById(teamId);
        if (!team || team.orgId !== orgId) return NextResponse.json({ error: "Invalid invitation team" }, { status: 400 });
      }

      // Generate cryptographically random token
      const token = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(token).digest("hex");

      // Expires in 7 days
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + 7);

      const invite = await container.repositories.invites.create({
        orgId,
        email: normalizedEmail,
        role: inviteRole,
        teamId: teamId ?? null,
        tokenHash,
        invitedBy: authUser.person.id,
        expiresAt,
      });

      await container.repositories.events.create({
        orgId,
        projectId: null,
        taskId: null,
        actorId: authUser.person.id,
        eventType: "USER_INVITED",
        payload: { inviteId: invite.id, email: normalizedEmail, role: inviteRole },
      });

      return NextResponse.json({
        emailDelivered: false,
        inviteUrl: `${new URL(request.url).origin}/invite/${token}`,
        invite: {
          id: invite.id,
          email: invite.email,
          role: invite.role,
          expiresAt: invite.expiresAt.toISOString(),
        },
      }, { status: 201 });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to create invite";
      return NextResponse.json({ error: message.includes("capacity") ? "Member capacity reached. Update the subscription." : "Failed to create invite" }, { status: message.includes("capacity") ? 409 : 500 });
    }
  });
}
