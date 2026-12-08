import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { withContainer } from "@/config/container";
import { NotificationService } from "@/application/notification/notification-service";

export async function GET() {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { repositories } = container;
      const service = new NotificationService(repositories.notifications);

      const [notifications, unreadCount] = await Promise.all([
        service.getForPerson(authUser.person.id),
        service.getUnreadCount(authUser.person.id),
      ]);

      return NextResponse.json({ notifications, unreadCount });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to fetch notifications" },
        { status: 500 },
      );
    }
  });
}

export async function PATCH(request: Request) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { repositories } = container;
      const service = new NotificationService(repositories.notifications);

      const body = await request.json();
      const { action, id } = body;

      if (action === "markRead" && id) {
        await service.markRead(id);
      } else if (action === "markAllRead") {
        await service.markAllRead(authUser.person.id);
      } else if (action === "dismiss" && id) {
        await service.dismiss(id);
      }

      return NextResponse.json({ ok: true });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to update notification" },
        { status: 500 },
      );
    }
  });
}
