import type { Repositories } from "@/application/services";
import type { Task } from "@/domain/tasks/task";
import type { TaskState } from "@/domain/tasks/task";
import type { QATask } from "@/domain/qa/qa-task";
import type { EscalationLevel, EscalationReason, EscalationState } from "./execution-access-policy";

const HOUR_MS = 60 * 60 * 1000;

interface EscalationInput {
  task: Task;
  state: TaskState | null;
  qa: QATask | null;
  hasOpenBlocker: boolean;
  blockerAgeHours: number | null;
  timezone: string;
  now: Date;
  workingHoursStart: number; // e.g. 9 for 9 AM
  workingHoursEnd: number;   // e.g. 18 for 6 PM
}

/**
 * Deterministic execution escalation engine.
 *
 * Converts execution facts into actionable urgency levels.
 * AI does NOT own this logic — it only interprets/explains the output.
 *
 * Rules are context-aware: working hours, weekends, blockers, QA stage,
 * deadline, priority, and recent activity all factor in.
 */
export class ExecutionEscalationService {
  constructor(private repos: Repositories) {}

  /**
   * Evaluate escalation for a single task.
   */
  evaluate(input: EscalationInput): EscalationState {
    const { task, state, qa, hasOpenBlocker, blockerAgeHours, timezone, now, workingHoursStart, workingHoursEnd } = input;

    const assignedAt = task.createdAt;
    const seenAt = task.seenAt ?? null;
    const acknowledgedAt = task.acknowledgedAt ?? null;
    const startedAt = task.startedAt ?? null;
    const lastUpdateAt = state?.lastUpdateAt ? new Date(state.lastUpdateAt) : null;
    const dueAt = task.dueDate ? new Date(task.dueDate + "T00:00:00Z") : null;

    const hoursSinceAssigned = (now.getTime() - assignedAt.getTime()) / HOUR_MS;
    const hoursSinceUpdate = lastUpdateAt ? (now.getTime() - lastUpdateAt.getTime()) / HOUR_MS : null;
    const hoursUntilDue = dueAt ? (dueAt.getTime() - now.getTime()) / HOUR_MS : null;

    const isWorkingHours = this.isWithinWorkingHours(now, timezone, workingHoursStart, workingHoursEnd);
    const isWeekend = this.isWeekend(now, timezone);

    // --- CRITICAL ---

    // Urgent production task overdue with no update
    if (task.priority === "urgent" && dueAt && hoursUntilDue !== null && hoursUntilDue < 0 && !hasOpenBlocker) {
      if (hoursSinceUpdate === null || hoursSinceUpdate > 4) {
        return this.makeState("CRITICAL", "OVERDUE", `Urgent task overdue ${Math.abs(Math.round(hoursUntilDue))}h with no recent update`, true, true, true);
      }
    }

    // Client commitment overdue and source task incomplete
    if (dueAt && hoursUntilDue !== null && hoursUntilDue < -24 && task.priority !== "low") {
      return this.makeState("CRITICAL", "COMMITMENT_AT_RISK", `Overdue ${Math.round(Math.abs(hoursUntilDue))}h — commitment at risk`, true, true, true);
    }

    // Blocked for more than 2 working days
    if (hasOpenBlocker && blockerAgeHours !== null && blockerAgeHours > 48) {
      return this.makeState("CRITICAL", "BLOCKED_TOO_LONG", `Blocked for ${Math.round(blockerAgeHours)}h`, true, true, true);
    }

    // --- URGENT ---

    // Overdue, no blocker, no recent update
    if (dueAt && hoursUntilDue !== null && hoursUntilDue < 0 && !hasOpenBlocker) {
      if (hoursSinceUpdate === null || hoursSinceUpdate > 6) {
        return this.makeState("URGENT", "OVERDUE", `Overdue ${Math.abs(Math.round(hoursUntilDue))}h, no recent update`, true, true, true);
      }
    }

    // Due within 2 hours, not started, no blocker
    if (dueAt && hoursUntilDue !== null && hoursUntilDue <= 2 && hoursUntilDue >= 0 && !startedAt && !hasOpenBlocker) {
      return this.makeState("URGENT", "DUE_SOON_NOT_STARTED", `Due in ${Math.round(hoursUntilDue)}h, not started`, true, true, true);
    }

    // QA changes pending for >1 day after developer knew
    if (qa && qa.status === "changes_requested" && hoursSinceUpdate !== null && hoursSinceUpdate > 24) {
      return this.makeState("URGENT", "QA_CHANGES_PENDING", `QA changes pending, no response for ${Math.round(hoursSinceUpdate)}h`, true, true, true);
    }

    // --- ATTENTION ---

    // Due today, not started, no blocker
    if (dueAt && hoursUntilDue !== null && hoursUntilDue <= 12 && hoursUntilDue >= 2 && !startedAt && !hasOpenBlocker) {
      return this.makeState("ATTENTION", "DUE_SOON_NOT_STARTED", `Due today, not started`, true, true, false);
    }

    // High priority, no recent update for 5+ working hours
    if ((task.priority === "high" || task.priority === "urgent") && hoursSinceUpdate !== null && hoursSinceUpdate > 5 && isWorkingHours && !hasOpenBlocker) {
      return this.makeState("ATTENTION", "NO_RECENT_UPDATE", `No update for ${Math.round(hoursSinceUpdate)}h`, true, true, false);
    }

    // Seen but not acknowledged (for tasks requiring acknowledgment)
    if (seenAt && !acknowledgedAt && task.acknowledgementRequired && hoursSinceAssigned > 4) {
      return this.makeState("ATTENTION", "UNACKNOWLEDGED", `Seen but not acknowledged for ${Math.round(hoursSinceAssigned)}h`, true, true, false);
    }

    // --- REMINDER ---

    // Assigned 2h ago, not seen
    if (hoursSinceAssigned > 2 && !seenAt) {
      return this.makeState("REMINDER", "UNSEEN", `Not seen for ${Math.round(hoursSinceAssigned)}h`, true, false, false);
    }

    // Started but no update for 4+ working hours (skip if recently blocked)
    if (startedAt && hoursSinceUpdate !== null && hoursSinceUpdate > 4 && isWorkingHours && !isWeekend) {
      if (!hasOpenBlocker || (blockerAgeHours !== null && blockerAgeHours > 6)) {
        return this.makeState("REMINDER", "NO_RECENT_UPDATE", `No update for ${Math.round(hoursSinceUpdate)}h`, true, false, false);
      }
    }

    // --- NORMAL ---
    return this.makeState("NORMAL", "NO_RECENT_UPDATE", "On track", false, false, false);
  }

  /**
   * Evaluate all tasks for an org, scoped to visible tasks.
   */
  async evaluateOrg(
    orgId: string,
    timezone: string,
    options: { teamPersonIds?: string[] } = {},
  ): Promise<Map<string, EscalationState>> {
    const allTasks = await this.repos.tasks.getByOrgId(orgId);
    const tasks = options.teamPersonIds
      ? allTasks.filter((t) => options.teamPersonIds!.includes(t.assignedTo))
      : allTasks;

    if (tasks.length === 0) return new Map();

    const taskIds = tasks.map((t) => t.id);
    const [states, qaTasks] = await Promise.all([
      this.repos.tasks.getStatesByTaskIds(taskIds),
      this.repos.qaTasks.getByOrg(orgId),
    ]);

    const blockers = await this.repos.blockers.getOpenByOrg(orgId);

    const qaBySource = new Map<string, QATask>();
    for (const qa of qaTasks) {
      if (qa.status !== "passed" && qa.status !== "cancelled") {
        qaBySource.set(qa.sourceTaskId, qa);
      }
    }

    const blockersByTask = new Map<string, { has: boolean; ageHours: number | null }>();
    const now = new Date();
    for (const b of blockers) {
      const ageHours = (now.getTime() - b.openedAt.getTime()) / HOUR_MS;
      blockersByTask.set(b.taskId, { has: true, ageHours });
    }

    const results = new Map<string, EscalationState>();
    for (const task of tasks) {
      const status = states.get(task.id)?.status ?? "active";
      if (status === "completed" || status === "cancelled") continue;

      const qa = qaBySource.get(task.id) ?? null;
      const blockerInfo = blockersByTask.get(task.id) ?? { has: false, ageHours: null };

      const escalation = this.evaluate({
        task,
        state: states.get(task.id) ?? null,
        qa,
        hasOpenBlocker: blockerInfo.has,
        blockerAgeHours: blockerInfo.ageHours,
        timezone,
        now,
        workingHoursStart: 9,
        workingHoursEnd: 18,
      });

      results.set(task.id, escalation);
    }

    return results;
  }

  private makeState(
    level: EscalationLevel,
    reason: EscalationReason,
    detail: string,
    notifyAssignee: boolean,
    notifyLead: boolean,
    notifyAdmin: boolean,
  ): EscalationState {
    return { level, reason, detail, notifyAssignee, notifyLead, notifyAdmin };
  }

  private isWithinWorkingHours(now: Date, _timezone: string, start: number, end: number): boolean {
    const hour = now.getUTCHours(); // Simplified; use timezone library for production
    return hour >= start && hour < end;
  }

  private isWeekend(now: Date, _timezone: string): boolean {
    const day = now.getUTCDay();
    return day === 0 || day === 6;
  }
}
