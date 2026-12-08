import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ inviteId: string }> },
) {
  if (process.env.APP_DATA_MODE === "postgres")
    return (
      await import("@/infrastructure/invitations/neon-handlers")
    ).revokeNeonInvite(_request, (await params).inviteId);
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(
    cookieStore.get("kept_session")?.value,
  );

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!can(authUser.person, "members:invite")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(
    () => sessionCookie,
    orgId,
    async (container) => {
      try {
        const { inviteId } = await params;
        const invite = await container.repositories.invites.getById(inviteId);

        if (!invite || invite.orgId !== orgId) {
          return NextResponse.json(
            { error: "Invite not found" },
            { status: 404 },
          );
        }

        if (invite.acceptedAt) {
          return NextResponse.json(
            { error: "Cannot revoke an accepted invite" },
            { status: 409 },
          );
        }

        await container.repositories.invites.markRevoked(inviteId);
        return NextResponse.json({ success: true });
      } catch {
        return NextResponse.json(
          { error: "Failed to revoke invite" },
          { status: 500 },
        );
      }
    },
  );
}
