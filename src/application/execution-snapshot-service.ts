import type { Repositories } from "@/application/services";
import type { Task } from "@/domain/tasks/task";
import type { TaskState } from "@/domain/tasks/task";

import type {
  TaskExecutionSnapshot,
  ExecutionOverview,
  TeamExecutionSummary,
  TimelineEvent,
} from "@/domain/execution/execution-snapshot";
import type { ExecutionState, AttentionItem, AttentionReason } from "@/domain/execution/execution-state";
import { getWorkDate, getWeekStart } from "@/lib/dates";

const STALE_THRESHOLD_HOURS = 24;

interface PersonInfo {
  id: string;
  name: string;
  role: string;
}

interface QATaskInfo {
  id: string;
  sourceTaskId: string;
  status: string;
  assignedTo: string;
  updatedAt: Date;
}

interface BlockerInfo {
  id: string;
  taskId: string;
  description: string;
  waitingOnType: string | null;
  openedAt: Date;
}

export class ExecutionSnapshotService {
  constructor(private repos: Repositories) {}

  /**
   * Batch-build execution snapshots for all active tasks in an org.
   * Single-pass loading to avoid N+1.
   */
  async getOrgExecutionSnapshots(
    orgId: string,
    timezone: string,
    options: { teamPersonIds?: string[] } = {},
  ): Promise<TaskExecutionSnapshot[]> {
    const now = new Date();
    const workDate = getWorkDate(timezone, now);
    const weekStart = getWeekStart(timezone, now);

    const allTasks = await this.repos.tasks.getByOrgId(orgId);

    if (allTasks.length === 0) return [];

    const taskIds = allTasks.map((t) => t.id);

    const [states, allPeople, allProjects, qaTasks, blockers, todayUpdates] = await Promise.all([
      this.repos.tasks.getStatesByTaskIds(taskIds),
      this.repos.people.getByOrgId(orgId),
      this.repos.projects.getByOrgId(orgId),
      this.repos.qaTasks.getByOrg(orgId).then((qa) => qa.filter((q) => q.status !== "cancelled" && q.status !== "passed")),
      this.repos.blockers.getOpenByOrg(orgId),
      this.repos.taskUpdates.getByOrgAndDate(orgId, workDate),
    ]);

    // Only currently executing work belongs in an execution snapshot.
    // "planned" tasks (e.g. next week's weekly plan) are not active yet and
    // must not inflate execution counts or attention items.
    const activeTasks = allTasks.filter((t) => {
      const status = states.get(t.id)?.status ?? "active";
      return status === "active" || status === "blocked";
    });

    const targetTasks = options.teamPersonIds
      ? activeTasks.filter((t) => options.teamPersonIds!.includes(t.assignedTo))
      : activeTasks;

    if (targetTasks.length === 0) return [];

    const peopleMap = new Map(allPeople.map((p) => [p.id, p]));
    const projectMap = new Map(allProjects.map((p) => [p.id, p]));

    const qaBySourceTask = new Map<string, QATaskInfo>();
    for (const qa of qaTasks) {
      qaBySourceTask.set(qa.sourceTaskId, qa);
    }

    const blockersByTask = new Map<string, BlockerInfo>();
    for (const b of blockers) {
      blockersByTask.set(b.taskId, b);
    }

    const updatedTodayTaskIds = new Set(todayUpdates.map((u) => u.taskId));

    return targetTasks.map((task) => {
      const state = states.get(task.id);
      const canonicalStatus = state?.status ?? "active";
      const project = projectMap.get(task.projectId);
      const assignee = peopleMap.get(task.assignedTo);
      const assignedBy = task.createdBy ? peopleMap.get(task.createdBy) : null;
      const qa = qaBySourceTask.get(task.id);
      const qaAssignee = qa ? peopleMap.get(qa.assignedTo) : null;
      const blocker = blockersByTask.get(task.id);

      const lastUpdateAt = state?.lastUpdateAt ? new Date(state.lastUpdateAt) : null;
      const lastActivityAt = this.computeLastActivityAt(task, lastUpdateAt, blocker ?? null);

      const executionState = this.deriveExecutionState(
        canonicalStatus,
        task,
        state ?? null,
        lastUpdateAt,
        qa ?? null,
        (blocker ?? null) as BlockerInfo | null,
        now,
        weekStart,
      );


      const isOverdue = task.dueDate
        ? task.dueDate < workDate && canonicalStatus !== "completed" && canonicalStatus !== "cancelled"
        : false;

      const dayUpdateStatus = task.requiresDailyUpdate
        ? updatedTodayTaskIds.has(task.id) ? "updated" as const : "pending" as const
        : "not_required" as const;

      return {
        taskId: task.id,
        title: task.title,
        projectId: task.projectId,
        projectName: project?.name ?? "",
        assigneeId: task.assignedTo,
        assigneeName: assignee?.name ?? "Unknown",
        assignedById: task.createdBy ?? null,
        assignedByName: assignedBy?.name ?? null,
        assignedAt: task.createdAt.toISOString(),

        seenAt: task.seenAt?.toISOString() ?? null,
        acknowledgedAt: task.acknowledgedAt?.toISOString() ?? null,
        startedAt: task.startedAt?.toISOString() ?? null,
        lastUpdateAt: lastUpdateAt?.toISOString() ?? null,
        lastUpdateType: state?.lastUpdateNote ? "progress" : null,
        lastUpdateText: state?.lastUpdateNote ?? null,

        executionState,

        blockedSince: blocker?.openedAt?.toISOString() ?? null,
        waitingOn: blocker?.waitingOnType ?? null,

        qaState: qa?.status ?? null,
        qaAssigneeName: qaAssignee?.name ?? null,
        qaUpdatedAt: qa?.updatedAt?.toISOString() ?? null,

        dueAt: task.dueDate ?? null,
        isOverdue,
        isStale: executionState === "STALE",

        lastEvidence: state?.lastUpdateNote ?? null,
        lastActivityAt: lastActivityAt?.toISOString() ?? null,

        dayUpdateStatus,

        priority: task.priority,
        canonicalStatus,
      };
    });
  }

  /**
   * Derive execution state from canonical status + task data.
   * Precedence: completed > cancelled > QA changes > QA active > blocker > submitted > stale > in_progress > started > acknowledged > seen > assigned
   */
  deriveExecutionState(
    canonicalStatus: string,
    task: Task,
    state: TaskState | null,
    lastUpdateAt: Date | null,
    qa: QATaskInfo | null,
    blocker: BlockerInfo | undefined | null,
    now: Date,
    weekStart: string,
  ): ExecutionState {
    if (canonicalStatus === "completed") return "COMPLETED";
    if (canonicalStatus === "cancelled") return "COMPLETED";

    if (qa) {
      if (qa.status === "changes_requested") return "CHANGES_REQUESTED";
      if (qa.status === "in_progress" || qa.status === "pending") return "IN_QA";
    }

    if (canonicalStatus === "blocked" || blocker) return "BLOCKED";

    // Submitted with no active QA task (e.g. QA passed or was cancelled)
    if (task.submittedAt && !qa) return "SUBMITTED";

    const isStale = this.isStaleTask(task, state, lastUpdateAt, now, weekStart);
    if (isStale && canonicalStatus === "active") return "STALE";

    if (canonicalStatus === "active" && lastUpdateAt) return "IN_PROGRESS";
    if (task.startedAt || (canonicalStatus === "active" && this.hasStartedWork(task, state))) return "STARTED";
    if (task.acknowledgedAt) return "ACKNOWLEDGED";
    if (task.seenAt) return "SEEN";
    return "ASSIGNED";
  }

  private isStaleTask(
    task: Task,
    state: TaskState | null,
    lastUpdateAt: Date | null,
    now: Date,
    _weekStart: string,
  ): boolean {
    if (!lastUpdateAt) {
      const assignedAt = task.createdAt;
      const hoursSinceAssigned = (now.getTime() - assignedAt.getTime()) / (1000 * 60 * 60);
      return hoursSinceAssigned > STALE_THRESHOLD_HOURS && !task.seenAt;
    }

    const hoursSinceUpdate = (now.getTime() - lastUpdateAt.getTime()) / (1000 * 60 * 60);
    return hoursSinceUpdate > STALE_THRESHOLD_HOURS;
  }

  private hasStartedWork(task: Task, state: TaskState | null): boolean {
    return !!task.startedAt || !!state?.lastUpdateAt || !!task.submittedAt;
  }

  private computeLastActivityAt(
    task: Task,
    lastUpdateAt: Date | null,
    blocker: BlockerInfo | null,
  ): Date | null {
    const candidates: Date[] = [];
    if (lastUpdateAt) candidates.push(lastUpdateAt);
    if (task.startedAt) candidates.push(task.startedAt);
    if (task.updatedAt) candidates.push(task.updatedAt);
    if (blocker?.openedAt) candidates.push(blocker.openedAt);
    if (candidates.length === 0) return null;
    return new Date(Math.max(...candidates.map((d) => d.getTime())));
  }

  /**
   * Build execution overview summary from snapshots.
   */
  buildOverview(snapshots: TaskExecutionSnapshot[]): ExecutionOverview {
    const active = snapshots.filter((s) => s.canonicalStatus !== "completed" && s.canonicalStatus !== "cancelled");
    return {
      totalActive: active.length,
      moving: active.filter((s) => s.executionState === "IN_PROGRESS" || s.executionState === "STARTED").length,
      notStarted: active.filter((s) => s.executionState === "ASSIGNED" || s.executionState === "SEEN" || s.executionState === "ACKNOWLEDGED").length,
      blocked: active.filter((s) => s.executionState === "BLOCKED").length,
      inQA: active.filter((s) => s.executionState === "IN_QA").length,
      changesRequested: active.filter((s) => s.executionState === "CHANGES_REQUESTED").length,
      needUpdate: active.filter((s) => s.isStale).length,
      overdue: active.filter((s) => s.isOverdue).length,
      unseenUrgent: active.filter((s) => !s.seenAt && (s.priority === "urgent" || s.priority === "high")).length,
      unacknowledgedHigh: active.filter((s) => !s.acknowledgedAt && s.priority === "high" && s.executionState === "ASSIGNED").length,
      stale: active.filter((s) => s.isStale).length,
    };
  }

  /**
   * Build per-person team execution summaries.
   */
  buildTeamSummaries(
    snapshots: TaskExecutionSnapshot[],
    personMap: Map<string, PersonInfo>,
  ): TeamExecutionSummary[] {
    const byPerson = new Map<string, TaskExecutionSnapshot[]>();
    for (const snap of snapshots) {
      const existing = byPerson.get(snap.assigneeId) ?? [];
      existing.push(snap);
      byPerson.set(snap.assigneeId, existing);
    }

    const result: TeamExecutionSummary[] = [];
    for (const [personId, personSnapshots] of byPerson) {
      const person = personMap.get(personId);
      if (!person) continue;

      const activeSnaps = personSnapshots.filter(
        (s) => s.canonicalStatus !== "completed" && s.canonicalStatus !== "cancelled",
      );

      const moving = activeSnaps.filter((s) => s.executionState === "IN_PROGRESS" || s.executionState === "STARTED");
      const lastUpdate = activeSnaps
        .filter((s) => s.lastActivityAt)
        .sort((a, b) => (b.lastActivityAt ?? "").localeCompare(a.lastActivityAt ?? ""))[0];

      const requiresUpdate = activeSnaps.filter((s) => s.dayUpdateStatus !== "not_required");
      const updatedToday = requiresUpdate.filter((s) => s.dayUpdateStatus === "updated").length;

      result.push({
        personId,
        personName: person.name,
        role: person.role,
        movingCount: moving.length,
        blockedCount: activeSnaps.filter((s) => s.executionState === "BLOCKED").length,
        inQACount: activeSnaps.filter((s) => s.executionState === "IN_QA").length,
        overdueCount: activeSnaps.filter((s) => s.isOverdue).length,
        currentFocusTitle: moving[0]?.title ?? activeSnaps[0]?.title ?? null,
        lastMeaningfulUpdateAt: lastUpdate?.lastActivityAt ?? null,
        tasksUpdatedToday: updatedToday,
        tasksRequiringUpdate: requiresUpdate.length,
      });
    }

    return result.sort((a, b) => a.personName.localeCompare(b.personName));
  }

  /**
   * Generate attention items from snapshots.
   */
  buildAttentionItems(
    snapshots: TaskExecutionSnapshot[],
    now: Date,
    workDate?: string,
  ): AttentionItem[] {
    const items: AttentionItem[] = [];

    for (const snap of snapshots) {
      if (snap.canonicalStatus === "completed" || snap.canonicalStatus === "cancelled") continue;

      if (snap.isOverdue) {
        items.push({
          reason: "OVERDUE",
          label: "Overdue",
          detail: `Due ${snap.dueAt ? new Date(snap.dueAt).toLocaleDateString() : "unknown"}`,
          taskId: snap.taskId,
          personId: snap.assigneeId,
          personName: snap.assigneeName,
          projectName: snap.projectName,
          taskTitle: snap.title,
        });
      }

      if (snap.executionState === "BLOCKED") {
        items.push({
          reason: "BLOCKED",
          label: "Blocked",
          detail: snap.waitingOn ? `Waiting on ${snap.waitingOn}` : snap.blockedSince ? `Blocked since ${new Date(snap.blockedSince).toLocaleDateString()}` : "Blocked",
          taskId: snap.taskId,
          personId: snap.assigneeId,
          personName: snap.assigneeName,
          projectName: snap.projectName,
          taskTitle: snap.title,
        });
      }

      if (snap.executionState === "CHANGES_REQUESTED") {
        items.push({
          reason: "QA_CHANGES_REQUESTED",
          label: "QA changes requested",
          detail: `QA: ${snap.qaAssigneeName ?? "Unknown"}`,
          taskId: snap.taskId,
          personId: snap.assigneeId,
          personName: snap.assigneeName,
          projectName: snap.projectName,
          taskTitle: snap.title,
        });
      }

      if (!snap.seenAt && snap.priority === "urgent") {
        const hoursSinceAssigned = snap.assignedAt
          ? (now.getTime() - new Date(snap.assignedAt).getTime()) / (1000 * 60 * 60)
          : 0;
        if (hoursSinceAssigned > 0.5) {
          items.push({
            reason: "UNSEEN_URGENT",
            label: "Unseen urgent task",
            detail: `Assigned ${snap.assignedAt ? new Date(snap.assignedAt).toLocaleTimeString() : "unknown"}`,
            taskId: snap.taskId,
            personId: snap.assigneeId,
            personName: snap.assigneeName,
            projectName: snap.projectName,
            taskTitle: snap.title,
          });
        }
      }

      if (!snap.acknowledgedAt && snap.priority === "high" && snap.executionState === "ASSIGNED") {
        items.push({
          reason: "UNACKNOWLEDGED_HIGH",
          label: "Needs acknowledgment",
          detail: snap.assignedAt
            ? `Assigned ${new Date(snap.assignedAt).toLocaleTimeString()}`
            : "High priority",
          taskId: snap.taskId,
          personId: snap.assigneeId,
          personName: snap.assigneeName,
          projectName: snap.projectName,
          taskTitle: snap.title,
        });
      }

      if (snap.isStale && snap.executionState === "STALE") {
        items.push({
          reason: "STALE",
          label: "Needs update",
          detail: snap.lastUpdateAt ? `Last update ${new Date(snap.lastUpdateAt).toLocaleDateString()}` : "No updates yet",
          taskId: snap.taskId,
          personId: snap.assigneeId,
          personName: snap.assigneeName,
          projectName: snap.projectName,
          taskTitle: snap.title,
        });
      }

      // Only active work that is already underway needs a daily update.
      // Assigned-but-not-started work is surfaced by its own section, and
      // stale work already produces a STALE attention item.
      const updateEligible =
        snap.executionState === "STARTED" ||
        snap.executionState === "IN_PROGRESS";

      if (snap.dayUpdateStatus === "pending" && updateEligible) {
        items.push({
          reason: "MISSING_DAILY_UPDATE",
          label: "Missing update",
          detail: "No update today",
          taskId: snap.taskId,
          personId: snap.assigneeId,
          personName: snap.assigneeName,
          projectName: snap.projectName,
          taskTitle: snap.title,
        });
      }

      const notStarted =
        snap.executionState === "ASSIGNED" ||
        snap.executionState === "SEEN" ||
        snap.executionState === "ACKNOWLEDGED";

      if (workDate && snap.dueAt === workDate && notStarted) {
        items.push({
          reason: "DUE_TODAY_NOT_STARTED",
          label: "Due today",
          detail: "Not started",
          taskId: snap.taskId,
          personId: snap.assigneeId,
          personName: snap.assigneeName,
          projectName: snap.projectName,
          taskTitle: snap.title,
        });
      }
    }

    return items.sort((a, b) => this.attentionRank(a.reason) - this.attentionRank(b.reason));
  }

  private attentionRank(reason: AttentionReason): number {
    const ranks: Record<AttentionReason, number> = {
      OVERDUE: 1,
      BLOCKED: 2,
      UNSEEN_URGENT: 3,
      UNACKNOWLEDGED_HIGH: 4,
      QA_CHANGES_REQUESTED: 5,
      STALE: 6,
      MISSING_DAILY_UPDATE: 7,
      DUE_TODAY_NOT_STARTED: 8,
    };
    return ranks[reason] ?? 99;
  }

  /**
   * Build timeline for a specific task from activity events + derived events.
   */
  async getTaskTimeline(orgId: string, taskId: string): Promise<TimelineEvent[]> {
    const events = await this.repos.events.getByProject(
      (await this.repos.tasks.getById(taskId))?.projectId ?? "",
      100,
    );
    const taskEvents = events
      .filter((e) => e.taskId === taskId)
      .sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());

    const actorIds = [...new Set(taskEvents.map((e) => e.actorId).filter((id): id is string => !!id))];
    const actors = await this.repos.people.getByIds(actorIds);
    const actorMap = new Map<string, string>();
    actors.forEach((person, id) => actorMap.set(id, person.name));

    return taskEvents.map((e) => ({
      id: e.id,
      eventType: e.eventType,
      label: this.formatTimelineLabel(e.eventType, e.payload),
      actorId: e.actorId,
      actorName: e.actorId ? (actorMap.get(e.actorId) ?? null) : null,
      occurredAt: e.occurredAt.toISOString(),
      payload: e.payload,
    }));
  }

  private formatTimelineLabel(eventType: string, _payload: Record<string, unknown>): string {
    const labelMap: Record<string, string> = {
      TASK_CREATED: "Task created",
      TASK_ASSIGNED: "Assigned",
      TASK_REASSIGNED: "Reassigned",
      TASK_VIEWED: "Seen",
      TASK_ACKNOWLEDGED: "Acknowledged",
      TASK_STARTED: "Work started",
      TASK_SUBMITTED: "Submitted for review",
      TASK_UPDATED: "Task updated",
      TASK_BLOCKED: "Blocked",
      TASK_COMPLETED: "Completed",
      TASK_CANCELLED: "Cancelled",
      TASK_UPDATE_CREATED: "Progress update",
      BLOCKER_REPORTED: "Blocker reported",
      BLOCKER_RESOLVED: "Blocker resolved",
      QA_ASSIGNED: "Sent to QA",
      QA_STARTED: "QA started",
      QA_CHANGES_REQUESTED: "Changes requested",
      QA_RESUBMITTED: "Resubmitted",
      QA_PASSED: "QA passed",
      GITHUB_PR_OPENED: "PR opened",
      GITHUB_PR_MERGED: "PR merged",
      GITHUB_COMMITS_PUSHED: "Commits pushed",
    };
    return labelMap[eventType] ?? eventType.replace(/_/g, " ").toLowerCase();
  }
}
