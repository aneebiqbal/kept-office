import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { cookies } from "next/headers";
import { isManager } from "@/application/authorization";
import { ExecutionEscalationService } from "@/application/execution-escalation-service";
import type { Repositories } from "@/application/services";
import { cronSecretConfigured, hasValidCronSecret } from "@/lib/cron-auth";

type EvalContainer = { repositories: Repositories };

/**
 * Scheduled escalation evaluator endpoint.
 *
 * Vercel Cron invokes GET with an `Authorization: Bearer <CRON_SECRET>`
 * header; the server enumerates every organisation and evaluates each one,
 * honouring its configured timezone. POST remains supported for a specific
 * `orgId` (bearer secret) or for an admin/manager session.
 *
 * Evaluates active tasks per org, detects escalation transitions, persists
 * transition events, and creates notifications ONLY on level change.
 */

async function evaluateOrg(
  orgId: string,
  timezone: string,
  container: EvalContainer,
): Promise<Response> {
  const result = await evaluateOrgInternal(orgId, timezone, container);

  return Response.json({
    ok: true,
    totalEvaluated: result.evaluated,
    transitionsDetected: result.transitions,
    notificationsCreated: result.notifications,
  });
}

async function evaluateOrgInternal(
  orgId: string,
  timezone: string,
  container: EvalContainer,
) {
  const { repositories } = container;
  const service = new ExecutionEscalationService(repositories);
  const escalations = await service.evaluateOrg(orgId, timezone);

  let transitions = 0;
  let notifications = 0;

  for (const [taskId, escalation] of escalations) {
    if (escalation.level === "NORMAL") continue;

    const lastEvents = await repositories.events.getByTaskAndType(
      taskId,
      "TASK_ESCALATION_CHANGED",
    );
    const lastLevel = lastEvents[0]?.payload?.level as string | undefined;

    if (lastLevel === escalation.level) continue;

    transitions++;

    await repositories.events.create({
      orgId,
      taskId,
      actorId: null,
      eventType: lastLevel ? "TASK_ESCALATION_CHANGED" : "TASK_ESCALATION_TRIGGERED",
      payload: {
        level: escalation.level,
        reason: escalation.reason,
        previousLevel: lastLevel ?? null,
        detail: escalation.detail,
      },
    });

    const task = await repositories.tasks.getById(taskId);
    if (!task) continue;

    if (escalation.notifyAssignee) {
      await repositories.notifications.create({
        orgId,
        personId: task.assignedTo,
        type: "ESCALATION_" + escalation.level,
        title: notificationTitle(escalation.level, task.title),
        message: escalation.detail,
        linkHref: "/tasks/" + taskId,
      });
      notifications++;
    }

    if (escalation.notifyLead) {
      const teams = await repositories.teams.getByOrgId(orgId);
      for (const team of teams) {
        const members = await repositories.teamMembers.getByTeamId(team.id);
        if (members.some((m) => m.personId === task.assignedTo) && team.leadId) {
          await repositories.notifications.create({
            orgId,
            personId: team.leadId,
            type: "ESCALATION_" + escalation.level,
            title: escalation.level + ": " + task.title,
            message: escalation.detail,
            linkHref: "/tasks/" + taskId,
          });
          notifications++;
          break;
        }
      }
    }
  }

  return { evaluated: escalations.size, transitions, notifications };
}

function notificationTitle(level: string, taskTitle: string): string {
  switch (level) {
    case "CRITICAL": return "Critical: " + taskTitle;
    case "URGENT": return "Urgent: " + taskTitle;
    case "ATTENTION": return "Needs attention: " + taskTitle;
    case "REMINDER": return "Reminder: " + taskTitle;
    default: return taskTitle;
  }
}

/** Vercel Cron entry point: evaluate every organisation. */
export async function GET(request: Request) {
  if (!cronSecretConfigured()) {
    return Response.json(
      { error: "CRON_SECRET is not configured. Set it to enable escalation evaluation." },
      { status: 503 },
    );
  }
  if (!hasValidCronSecret(request)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgIds = await withContainer(() => null, "", async (container) =>
    container.repositories.organizations.listOrganisationIds(),
  );

  let totalEvaluated = 0;
  let totalTransitions = 0;
  let totalNotifications = 0;

  for (const orgId of orgIds) {
    const result = await withContainer(() => null, orgId, async (container) => {
      const organization = await container.repositories.organizations.getById(orgId);
      return evaluateOrgInternal(orgId, organization?.timezone ?? "UTC", container);
    });
    totalEvaluated += result.evaluated;
    totalTransitions += result.transitions;
    totalNotifications += result.notifications;
  }

  return Response.json({
    ok: true,
    organisations: orgIds.length,
    totalEvaluated,
    totalTransitions,
    totalNotifications,
  });
}

export async function POST(request: Request) {
  // Path 1: Cron secret (server-to-server scheduled job)
  if (cronSecretConfigured() && hasValidCronSecret(request)) {
    let orgId: string | undefined;
    try {
      const body = await request.json();
      orgId = body?.orgId;
    } catch {
      // No body
    }
    if (!orgId) {
      return Response.json({ error: "orgId required" }, { status: 400 });
    }
    return withContainer(() => null, orgId, async (container) => {
      const organization = await container.repositories.organizations.getById(orgId);
      return evaluateOrg(orgId, organization?.timezone ?? "UTC", container);
    });
  }

  // Path 2: Admin/Manager session
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser || !isManager(authUser.person)) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  return withContainer(() => sessionCookie ?? null, orgId, (container) =>
    evaluateOrg(orgId, authUser.organization.timezone, container),
  );
}
