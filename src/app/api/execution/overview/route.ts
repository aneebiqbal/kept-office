import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getWorkDate } from "@/lib/dates";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { isManager } from "@/application/authorization";
import { ExecutionSnapshotService } from "@/application/execution-snapshot-service";
import { TaskVisibilityService } from "@/application/task-visibility-service";

export async function GET() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isManager(authUser.person)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;
    const timezone = authUser.organization.timezone;
    const workDate = getWorkDate(timezone);

    // Match the overview page: promote planned tasks whose week has arrived
    // before building snapshots.
    await new TaskVisibilityService(repositories).activateDue(orgId, timezone);

    const service = new ExecutionSnapshotService(repositories);

    const snapshots = await service.getOrgExecutionSnapshots(orgId, timezone);
    const overview = service.buildOverview(snapshots);
    const attention = service.buildAttentionItems(snapshots, new Date(), workDate);

    return Response.json({
      overview,
      attention: attention.slice(0, 20),
      snapshots,
    });
  });
}
