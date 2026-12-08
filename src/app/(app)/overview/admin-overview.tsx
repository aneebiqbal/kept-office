"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useCallback } from "react";
import {
  AlertCircle, Clock, Eye, EyeOff,
  Minus, Play, Plus, Send, Shield, XCircle,
  MessageSquare, Timer, ChevronRight,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { AssignTaskSheet } from "@/components/task/assign-task-sheet";
import { formatEventType } from "@/lib/events/format-event";
import type { ExecutionOverview, TeamExecutionSummary } from "@/domain/execution/execution-snapshot";
import type { TaskExecutionSnapshot } from "@/domain/execution/execution-snapshot";
import type { ExecutionState, AttentionItem } from "@/domain/execution/execution-state";
import { ExecutionDrawer } from "./execution-drawer";
import { useLiveRefresh } from "@/lib/hooks/use-live-refresh";
import { AdminEscalationCenter } from "@/components/execution/admin-escalation-center";

interface AdminOverviewProps {
  workDate: string;
  projects: Array<{ id: string; name: string }>;
  people: Array<{ id: string; name: string }>;
  recentEvents: Array<{
    id: string;
    actorName: string | null;
    eventType: string;
    payload: Record<string, unknown>;
    occurredAt: string;
  }>;
  openCommitments: Array<{
    id: string;
    text: string;
    dueAt: string | null;
    projectName: string;
    ownerName: string;
  }>;
  executionOverview: ExecutionOverview | null;
  attentionItems: AttentionItem[];
  teamSummaries: TeamExecutionSummary[];
  executionSnapshots: TaskExecutionSnapshot[];
}

function executionStateLabel(state: ExecutionState): string {
  const map: Record<ExecutionState, string> = {
    ASSIGNED: "Not started",
    SEEN: "Seen",
    ACKNOWLEDGED: "Acknowledged",
    STARTED: "Started",
    IN_PROGRESS: "In progress",
    BLOCKED: "Blocked",
    SUBMITTED: "Submitted",
    IN_QA: "In QA",
    CHANGES_REQUESTED: "Changes requested",
    COMPLETED: "Completed",
    STALE: "Needs update",
  };
  return map[state] ?? state;
}

function executionStateTone(state: ExecutionState): string {
  switch (state) {
    case "IN_PROGRESS":
    case "STARTED":
      return "text-info";
    case "BLOCKED":
    case "CHANGES_REQUESTED":
      return "text-danger";
    case "IN_QA":
    case "SUBMITTED":
      return "text-primary";
    case "STALE":
      return "text-warning";
    case "SEEN":
    case "ACKNOWLEDGED":
      return "text-text-muted";
    case "ASSIGNED":
      return "text-text-faint";
    default:
      return "text-text-muted";
  }
}

function relativeTime(iso: string | null): string {
  if (!iso) return "—";
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

function dueLabel(iso: string | null): string {
  if (!iso) return "No due date";
  const now = new Date();
  const nowPart = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const duePart = iso.slice(0, 10);
  const diffDays = Math.round(
    (new Date(`${duePart}T00:00:00`).getTime() - new Date(`${nowPart}T00:00:00`).getTime()) /
      (1000 * 60 * 60 * 24),
  );
  if (diffDays < 0) return `Overdue ${Math.abs(diffDays)}d`;
  if (diffDays === 0) return "Due today";
  if (diffDays === 1) return "Due tomorrow";
  return `Due in ${diffDays}d`;
}

function AttentionCard({ item, onOpen }: { item: AttentionItem; onOpen: (taskId: string) => void }) {
  const iconMap: Record<string, React.ReactNode> = {
    OVERDUE: <AlertCircle className="h-4 w-4 text-danger" />,
    BLOCKED: <Minus className="h-4 w-4 text-danger" />,
    UNSEEN_URGENT: <EyeOff className="h-4 w-4 text-warning" />,
    UNACKNOWLEDGED_HIGH: <Eye className="h-4 w-4 text-warning" />,
    QA_CHANGES_REQUESTED: <XCircle className="h-4 w-4 text-danger" />,
    STALE: <Timer className="h-4 w-4 text-warning" />,
    MISSING_DAILY_UPDATE: <MessageSquare className="h-4 w-4 text-warning" />,
    DUE_TODAY_NOT_STARTED: <Clock className="h-4 w-4 text-warning" />,
  };

  return (
    <button
      onClick={() => onOpen(item.taskId)}
      className="flex w-full items-center gap-3 rounded-lg border border-border-subtle bg-surface px-4 py-3 text-left transition-colors hover:bg-surface-muted"
    >
      <div className="flex-shrink-0">{iconMap[item.reason] ?? <AlertCircle className="h-4 w-4 text-warning" />}</div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-text">{item.taskTitle}</p>
        <p className="text-xs text-text-muted">{item.personName} · {item.projectName}</p>
      </div>
      <div className="flex-shrink-0 text-right">
        <p className="text-xs font-medium text-warning">{item.label}</p>
        <p className="text-xs text-text-faint">{item.detail}</p>
      </div>
      <ChevronRight className="h-4 w-4 flex-shrink-0 text-text-faint" />
    </button>
  );
}

function TeamExecutionRow({ summary }: { summary: TeamExecutionSummary }) {
  const badges: React.ReactNode[] = [];
  if (summary.movingCount > 0) {
    badges.push(
      <Badge key="moving" tone="info">
        <Play className="h-3 w-3" /> {summary.movingCount} moving
      </Badge>,
    );
  }
  if (summary.blockedCount > 0) {
    badges.push(
      <Badge key="blocked" tone="danger">
        <Minus className="h-3 w-3" /> {summary.blockedCount} blocked
      </Badge>,
    );
  }
  if (summary.inQACount > 0) {
    badges.push(
      <Badge key="qa" tone="primary">
        <Shield className="h-3 w-3" /> {summary.inQACount} in QA
      </Badge>,
    );
  }
  if (summary.overdueCount > 0) {
    badges.push(
      <Badge key="overdue" tone="danger">
        <AlertCircle className="h-3 w-3" /> {summary.overdueCount} overdue
      </Badge>,
    );
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <Avatar name={summary.personName} size="md" />
          <div>
            <Link
              href={`/people/${summary.personId}`}
              className="text-[15px] font-semibold text-text hover:underline"
            >
              {summary.personName}
            </Link>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              {badges.length > 0 ? badges : (
                <Badge tone="neutral">No active tasks</Badge>
              )}
            </div>
          </div>
        </div>
        <div className="text-right">
          <p className="text-xs text-text-muted">Last update</p>
          <p className="text-xs font-medium text-text-faint" suppressHydrationWarning>{relativeTime(summary.lastMeaningfulUpdateAt)}</p>
        </div>
      </div>
      {summary.currentFocusTitle && (
        <p className="mt-2 text-xs text-text-muted">
          <span className="font-medium text-text-faint">Current:</span> {summary.currentFocusTitle}
        </p>
      )}
    </Card>
  );
}

const OVERVIEW_PAGE_SIZE = 10;

export function AdminOverview({
  workDate,
  projects,
  people,
  recentEvents,
  openCommitments,
  executionOverview,
  attentionItems,
  teamSummaries,
  executionSnapshots,
}: AdminOverviewProps) {
  const router = useRouter();
  const [assignOpen, setAssignOpen] = useState(false);
  const [assignFor, setAssignFor] = useState<string | null>(null);
  const [drawerTaskId, setDrawerTaskId] = useState<string | null>(null);
  const [filterState, setFilterState] = useState<string>("all");
  const [filterPersonId, setFilterPersonId] = useState<string>("all");
  const [visibleCount, setVisibleCount] = useState(OVERVIEW_PAGE_SIZE);

  // Refresh on focus/visibility only. A 45s router.refresh() re-ran the whole
  // server page and was a major source of background database load.
  useLiveRefresh(() => {
    router.refresh();
  }, { intervalMs: 0 });

  const [brief, setBrief] = useState<string | null>(null);
  const loadBrief = useCallback(() => {
    fetch("/api/execution/escalation-brief")
      .then((r) => r.json())
      .then((d) => setBrief(d.brief ?? null))
      .catch(() => setBrief(null));
  }, []);

  // Refresh a generated brief when the page regains focus. No polling — the
  // brief is AI-generated and should not be regenerated on a timer.
  useLiveRefresh(() => {
    if (brief) loadBrief();
  }, { intervalMs: 0 });

  const formattedDate = new Date(`${workDate}T00:00:00`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const movingTasks = executionSnapshots.filter(
    (s) => s.executionState === "IN_PROGRESS" || s.executionState === "STARTED",
  );
  const notStartedTasks = executionSnapshots.filter(
    (s) => s.executionState === "ASSIGNED" || s.executionState === "SEEN" || s.executionState === "ACKNOWLEDGED",
  );
  const submittedTasks = executionSnapshots.filter(
    (s) => s.executionState === "SUBMITTED" || s.executionState === "IN_QA" || s.executionState === "CHANGES_REQUESTED",
  );

  const personFilteredSnapshots = filterPersonId === "all"
    ? executionSnapshots
    : executionSnapshots.filter((s) => s.assigneeId === filterPersonId || s.assignedById === filterPersonId);

  const filteredSnapshots = filterState === "all"
    ? personFilteredSnapshots
    : personFilteredSnapshots.filter((s) => {
        switch (filterState) {
          case "needs_attention": return attentionItems.some((a) => a.taskId === s.taskId);
          case "in_progress": return s.executionState === "IN_PROGRESS" || s.executionState === "STARTED";
          case "blocked": return s.executionState === "BLOCKED";
          case "in_qa": return s.executionState === "IN_QA" || s.executionState === "SUBMITTED";
          case "submitted": return s.executionState === "SUBMITTED";
          case "overdue": return s.isOverdue;
          default: return true;
        }
      });

  const visibleSnapshots = filteredSnapshots.slice(0, visibleCount);
  const hasMore = filteredSnapshots.length > visibleCount;

  function openAssign(personId?: string) {
    setAssignFor(personId ?? null);
    setAssignOpen(true);
  }

  return (
    <>
      {/* AI Brief */}
      <div className="mb-4 flex items-center justify-between rounded-xl border border-border-subtle bg-surface-muted px-4 py-3">
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-text-faint">Daily Brief</p>
          <p className="mt-0.5 text-sm text-text">
            {brief ? brief : <button onClick={loadBrief} className="text-primary hover:underline">Generate brief</button>}
          </p>
        </div>
        {brief && (
          <button onClick={loadBrief} className="ml-3 flex-shrink-0 text-xs text-text-faint hover:text-text">
            Refresh
          </button>
        )}
      </div>

      {/* Header */}
      <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <p className="text-sm font-medium uppercase tracking-[0.14em] text-text-faint">Team Execution</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text md:text-3xl">
            {formattedDate}
          </h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button icon={<Plus className="h-3.5 w-3.5" />} onClick={() => openAssign()}>
            Assign Work
          </Button>
          <Link href="/weekly-plan">
            <Button variant="secondary" icon={<Clock className="h-3.5 w-3.5" />}>Weekly Plan</Button>
          </Link>
        </div>
      </div>

      {/* Execution Summary */}
      {executionOverview && (
        <div className="mb-6 rounded-xl border border-border-subtle bg-surface p-5">
          <p className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-text-faint">Execution at a glance</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
            <div className="rounded-lg bg-surface-muted px-3 py-2">
              <p className="text-lg font-semibold text-text">{executionOverview.totalActive}</p>
              <p className="text-xs text-text-muted">Active</p>
            </div>
            <div className="rounded-lg bg-surface-muted px-3 py-2">
              <p className="text-lg font-semibold text-info">{executionOverview.moving}</p>
              <p className="text-xs text-text-muted">Moving</p>
            </div>
            <div className="rounded-lg bg-surface-muted px-3 py-2">
              <p className="text-lg font-semibold text-text-faint">{executionOverview.notStarted}</p>
              <p className="text-xs text-text-muted">Not started</p>
            </div>
            <div className="rounded-lg bg-surface-muted px-3 py-2">
              <p className="text-lg font-semibold text-danger">{executionOverview.blocked}</p>
              <p className="text-xs text-text-muted">Blocked</p>
            </div>
            <div className="rounded-lg bg-surface-muted px-3 py-2">
              <p className="text-lg font-semibold text-primary">{executionOverview.inQA}</p>
              <p className="text-xs text-text-muted">In QA</p>
            </div>
            {executionOverview.stale > 0 && (
              <div className="rounded-lg bg-warning-bg px-3 py-2">
                <p className="text-lg font-semibold text-warning">{executionOverview.stale}</p>
                <p className="text-xs text-text-muted">Need update</p>
              </div>
            )}
            {executionOverview.overdue > 0 && (
              <div className="rounded-lg bg-danger-bg px-3 py-2">
                <p className="text-lg font-semibold text-danger">{executionOverview.overdue}</p>
                <p className="text-xs text-text-muted">Overdue</p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Needs Attention */}
      {attentionItems.length > 0 && (
        <div className="mb-6">
          <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">
            Needs Attention ({attentionItems.length})
          </h2>
          <div className="space-y-1.5">
            {attentionItems.slice(0, 10).map((item) => (
              <AttentionCard key={`${item.reason}-${item.taskId}`} item={item} onOpen={setDrawerTaskId} />
            ))}
            {attentionItems.length > 10 && (
              <p className="text-xs text-text-faint py-1">
                + {attentionItems.length - 10} more items
              </p>
            )}
          </div>
        </div>
      )}

      <div className="grid gap-6 xl:grid-cols-3">
        <div className="space-y-6 xl:col-span-2">
          {/* Active Work */}
          <section>
            <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">
              Active Work ({movingTasks.length})
            </h2>
            <div className="space-y-2">
              {movingTasks.length === 0 ? (
                <Card className="p-5">
                  <p className="text-sm text-text-muted">No tasks currently in progress.</p>
                </Card>
              ) : (
                movingTasks.slice(0, 8).map((snap) => (
                  <button
                    key={snap.taskId}
                    onClick={() => setDrawerTaskId(snap.taskId)}
                    className="flex w-full items-center gap-3 rounded-lg border border-border-subtle bg-surface px-4 py-3 text-left transition-colors hover:bg-surface-muted"
                  >
                    <Avatar name={snap.assigneeName} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-text">{snap.title}</p>
                      <p className="text-xs text-text-muted">
                        {snap.assigneeName} · {snap.projectName}
                      </p>
                    </div>
                    <div className="flex-shrink-0 text-right">
                      <p className={`text-xs font-medium ${executionStateTone(snap.executionState)}`}>
                        {executionStateLabel(snap.executionState)}
                      </p>
                      <p className="text-xs text-text-faint" suppressHydrationWarning>
                        {relativeTime(snap.lastActivityAt)}
                      </p>
                    </div>
                    <ChevronRight className="h-4 w-4 flex-shrink-0 text-text-faint" />
                  </button>
                ))
              )}
            </div>
          </section>

          {/* Not Started */}
          {notStartedTasks.length > 0 && (
            <section>
              <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">
                Assigned, Not Started ({notStartedTasks.length})
              </h2>
              <div className="space-y-1.5">
                {notStartedTasks.slice(0, 5).map((snap) => (
                  <button
                    key={snap.taskId}
                    onClick={() => setDrawerTaskId(snap.taskId)}
                    className="flex w-full items-center gap-3 rounded-lg border border-border-subtle bg-surface px-3 py-2.5 text-left transition-colors hover:bg-surface-muted"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-text">{snap.title}</p>
                      <p className="text-xs text-text-muted" suppressHydrationWarning>
                        {snap.assigneeName} · {relativeTime(snap.assignedAt)}
                        {snap.seenAt && " · seen"}
                      </p>
                    </div>
                    <span className="text-xs text-text-faint" suppressHydrationWarning>{dueLabel(snap.dueAt)}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Submitted / In QA */}
          {submittedTasks.length > 0 && (
            <section>
              <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">
                Submitted / In QA ({submittedTasks.length})
              </h2>
              <div className="space-y-1.5">
                {submittedTasks.slice(0, 5).map((snap) => (
                  <button
                    key={snap.taskId}
                    onClick={() => setDrawerTaskId(snap.taskId)}
                    className="flex w-full items-center gap-3 rounded-lg border border-border-subtle bg-surface px-3 py-2.5 text-left transition-colors hover:bg-surface-muted"
                  >
                    <Send className="h-4 w-4 flex-shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-text">{snap.title}</p>
                      <p className="text-xs text-text-muted">
                        {snap.assigneeName} · QA: {snap.qaAssigneeName ?? "—"}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-primary">
                      {executionStateLabel(snap.executionState)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Team Execution Rows */}
          <section>
            <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">Team</h2>
            <div className="space-y-2">
              {teamSummaries.length === 0 ? (
                <Card className="p-5">
                  <p className="text-sm text-text-muted">No active people.</p>
                </Card>
              ) : (
                teamSummaries.map((summary) => (
                  <TeamExecutionRow key={summary.personId} summary={summary} />
                ))
              )}
            </div>
          </section>
        </div>

        <div className="space-y-6">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { key: "all", label: "All" },
                { key: "needs_attention", label: "Attention" },
                { key: "in_progress", label: "In Progress" },
                { key: "blocked", label: "Blocked" },
                { key: "in_qa", label: "QA" },
                { key: "overdue", label: "Overdue" },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => { setFilterState(f.key); setVisibleCount(OVERVIEW_PAGE_SIZE); }}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    filterState === f.key
                      ? "bg-primary text-white"
                      : "text-text-muted hover:bg-surface-muted"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <select
              value={filterPersonId}
              onChange={(e) => { setFilterPersonId(e.target.value); setVisibleCount(OVERVIEW_PAGE_SIZE); }}
              className="rounded-md border border-border-subtle bg-surface px-2 py-1 text-xs text-text"
            >
              <option value="all">All people</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          {/* Task List */}
          <section>
            <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">
              Tasks ({filteredSnapshots.length})
            </h2>
            <div className="space-y-1">
              {visibleSnapshots.length === 0 ? (
                <Card className="p-5">
                  <p className="text-sm text-text-muted">No tasks match the current filters.</p>
                </Card>
              ) : (
                visibleSnapshots.map((snap) => (
                  <button
                    key={snap.taskId}
                    onClick={() => setDrawerTaskId(snap.taskId)}
                    className="flex w-full items-center gap-2.5 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-left transition-colors hover:bg-surface-muted"
                  >
                    <Avatar name={snap.assigneeName} size="xs" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-text">{snap.title}</p>
                      <p className="text-xs text-text-faint">{snap.assigneeName}</p>
                    </div>
                    <div className="flex-shrink-0 text-right">
                      <p className={`text-xs font-medium ${executionStateTone(snap.executionState)}`}>
                        {executionStateLabel(snap.executionState)}
                      </p>
                      {snap.isOverdue && (
                        <p className="text-xs text-danger">Overdue</p>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
            {hasMore && (
              <div className="mt-3 text-center">
                <button
                  onClick={() => setVisibleCount((prev) => prev + OVERVIEW_PAGE_SIZE)}
                  className="rounded-lg border border-border-subtle bg-surface px-4 py-2 text-sm font-medium text-text hover:bg-surface-muted"
                >
                  Show more ({filteredSnapshots.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </section>

          {/* Recent Activity */}
          <section>
            <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">Recent Activity</h2>
            <Card className="divide-y divide-border-subtle p-0">
              {recentEvents.length === 0 ? (
                <p className="p-5 text-sm text-text-muted">No recent activity.</p>
              ) : (
                recentEvents.slice(0, 8).map((event) => (
                  <div key={event.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate text-sm text-text">
                        {formatEventType(event.eventType)}
                        {event.payload?.title ? `: ${String(event.payload.title).slice(0, 40)}` : ""}
                      </p>
                      {event.actorName && (
                        <p className="text-xs text-text-faint">{event.actorName}</p>
                      )}
                    </div>
                    <span className="flex-shrink-0 text-xs text-text-faint" suppressHydrationWarning>
                      {relativeTime(event.occurredAt)}
                    </span>
                  </div>
                ))
              )}
            </Card>
          </section>

          {/* Commitments */}
          <section>
            <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">Commitments</h2>
            <Card className="divide-y divide-border-subtle p-0">
              {openCommitments.length === 0 ? (
                <p className="p-5 text-sm text-text-muted">No open commitments.</p>
              ) : (
                openCommitments.slice(0, 4).map((c) => (
                  <div key={c.id} className="px-4 py-3">
                    <p className="text-xs font-medium text-text-faint">{c.projectName}</p>
                    <p className="mt-0.5 text-sm text-text">{c.text}</p>
                    <p className="mt-0.5 text-xs text-text-muted" suppressHydrationWarning>
                      {c.ownerName}
                      {c.dueAt && ` · ${dueLabel(c.dueAt)}`}
                    </p>
                  </div>
                ))
              )}
            </Card>
          </section>
        </div>
      </div>

      {/* Escalation Center */}
      <div className="mt-8 mb-6">
        <h2 className="mb-4 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">
          Escalation Center
        </h2>
        <AdminEscalationCenter />
      </div>

      <AssignTaskSheet
        open={assignOpen}
        onClose={() => setAssignOpen(false)}
        projects={projects}
        people={people}
        defaultAssigneeId={assignFor ?? undefined}
        onAssigned={() => router.refresh()}
      />

      {drawerTaskId && (
        <ExecutionDrawer
          taskId={drawerTaskId}
          onClose={() => setDrawerTaskId(null)}
          onRefresh={() => router.refresh()}
        />
      )}
    </>
  );
}
