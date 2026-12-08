"use client";

import { useMemo, useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  LogIn, LogOut, Sparkles, AlertCircle, CheckCircle2,
  ChevronRight,
} from "lucide-react";
import { TaskCard, type TaskCardData } from "@/components/task/task-card";
import { TaskUpdateSheet, type UpdateChoiceValue } from "@/components/task/task-update-sheet";
import { DeveloperWarningBanner } from "@/components/execution/developer-warning-banner";
import type { EscalationLevel } from "@/application/execution-access-policy";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface Person {
  id: string;
  name: string;
}

interface CommitmentData {
  id: string;
  text: string;
  projectName: string;
  dueAt: string | null;
}

interface SessionData {
  id: string;
  checkedInAt: string;
  dayClosedAt: string | null;
  checkedOutAt: string | null;
}

interface TodayClientProps {
  userName: string;
  greeting: string;
  workDate: string;
  timezone: string;
  weekLabel: string;
  isWeekday: boolean;
  session: SessionData | null;
  previousUnclosed: Array<{ workDate: string; sessionId: string }>;
  tasks: Array<TaskCardData & {
    plannedWeek: string | null;
    requiresDailyUpdate: boolean;
    source: string;
    startDate: string | null;
  }>;
  commitments: CommitmentData[];
  people: Person[];
  unreadNotifications: number;
  todayUpdatesMap: Map<string, {
    id: string;
    choice: UpdateChoiceValue;
    note: string;
    personId: string;
    canEdit: boolean;
    waitingOnType: string | null;
    waitingOnPersonId: string | null;
  }>;
  escalationWarnings: Array<{ taskId: string; title: string; escalationLevel: EscalationLevel; detail: string; dueAt: string | null }>;
}

interface TodayUpdateState {
  id?: string;
  choice: UpdateChoiceValue;
  note: string;
  personId?: string;
  canEdit?: boolean;
  waitingOnType?: string | null;
  waitingOnPersonId?: string | null;
}

type SessionState = "not_started" | "checked_in" | "day_closed" | "checked_out";

const PRIORITY_ORDER: Record<string, number> = {
  urgent: 0,
  high: 1,
  normal: 2,
  low: 3,
};

function formatTimer(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export function TodayClient({
  userName,
  greeting,
  workDate,
  timezone: _timezone,
  weekLabel: _weekLabel,
  isWeekday,
  session: initialSession,
  previousUnclosed,
  tasks,
  commitments,
  people,
  unreadNotifications: initialUnread,
  todayUpdatesMap,
  escalationWarnings,
}: TodayClientProps) {
  const router = useRouter();
  const { show } = useToast();

  const [session, setSession] = useState<SessionData | null>(initialSession);
  const [sessionState, setSessionState] = useState<SessionState>(() => {
    if (initialSession?.checkedOutAt) return "checked_out";
    if (initialSession?.dayClosedAt) return "day_closed";
    if (initialSession) return "checked_in";
    return "not_started";
  });
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [updates, setUpdates] = useState<Record<string, TodayUpdateState>>({});
  const [activeSheetId, setActiveSheetId] = useState<string | null>(null);
  const closeUpdateSheet = useCallback(() => setActiveSheetId(null), []);
  const [isClosing, setIsClosing] = useState(false);
  const [missingOnClose, setMissingOnClose] = useState<Array<{ taskId: string; title: string; projectId: string }>>([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [showSignOutWarning, setShowSignOutWarning] = useState(false);

  const focusTasks = useMemo(() => {
    return tasks
      .filter((t) =>
        (t.status === "active" || t.status === "blocked" || (t.status === "completed" && t.hasUpdateToday)) &&
        (!t.plannedWeek || t.plannedWeek <= workDate),
      )
      .sort((a, b) => {
        const aOverdue = a.dueDate && a.dueDate < workDate ? 0 : 1;
        const bOverdue = b.dueDate && b.dueDate < workDate ? 0 : 1;
        if (aOverdue !== bOverdue) return aOverdue - bOverdue;
        const aDueToday = a.dueDate === workDate ? 0 : 1;
        const bDueToday = b.dueDate === workDate ? 0 : 1;
        if (aDueToday !== bDueToday) return aDueToday - bDueToday;
        return (PRIORITY_ORDER[a.priority] ?? 2) - (PRIORITY_ORDER[b.priority] ?? 2);
      });
  }, [tasks, workDate]);

  const weekTasks = useMemo(
    () => tasks.filter((t) => t.plannedWeek && t.plannedWeek <= workDate && t.status !== "cancelled"),
    [tasks, workDate],
  );

  const isUpdated = useCallback((t: (typeof tasks)[number]) => {
    return t.hasUpdateToday || !!updates[t.id];
  }, [updates]);

  const accountable = focusTasks.filter((t) => t.requiresDailyUpdate);
  const updatedCount = accountable.filter(isUpdated).length;
  const blockedCount = focusTasks.filter((t) => t.status === "blocked").length;
  const missingTasks = accountable.filter((t) => !isUpdated(t));
  const activeSheet = activeSheetId ? tasks.find((t) => t.id === activeSheetId) : null;
  const localUpdate = activeSheet ? updates[activeSheet.id] : undefined;
  const existingUpdate = localUpdate?.id
    ? {
        id: localUpdate.id,
        choice: localUpdate.choice,
        note: localUpdate.note,
        canEdit: localUpdate.canEdit ?? true,
        waitingOnType: localUpdate.waitingOnType ?? null,
        waitingOnPersonId: localUpdate.waitingOnPersonId ?? null,
      }
    : activeSheet
      ? todayUpdatesMap.get(activeSheet.id) ?? null
      : null;
  const canEditUpdate = useCallback((taskId: string) => {
    const taskUpdate = updates[taskId]?.id ? updates[taskId] : todayUpdatesMap.get(taskId);
    return taskUpdate?.canEdit === true;
  }, [updates, todayUpdatesMap]);

  useEffect(() => {
    if (!session?.checkedInAt || session.checkedOutAt) return;
    const interval = setInterval(() => {
      setElapsedMs(Date.now() - new Date(session.checkedInAt).getTime());
    }, 1000);
    setElapsedMs(Date.now() - new Date(session.checkedInAt).getTime());
    return () => clearInterval(interval);
  }, [session]);

  const needsAction = accountable.length > 0 && missingTasks.length > 0;

  async function handleCheckIn() {
    setCheckingIn(true);
    try {
      const res = await fetch("/api/day-start", { method: "POST" });
      if (!res.ok) {
        const data = await res.json();
        show(data.error ?? "Couldn't start your day. Try again.", "danger");
        return;
      }
      const data = await res.json();
      setSession({ id: "", checkedInAt: data.checkedInAt, dayClosedAt: null, checkedOutAt: null });
      setSessionState("checked_in");
      show("You're checked in. Work this list, then close your day.");
    } catch {
      show("Couldn't check in. Please try again.", "danger");
    } finally {
      setCheckingIn(false);
    }
  }

  async function handleUpdate(
    taskId: string,
    choice: UpdateChoiceValue,
    note: string,
    editId?: string,
    waitingOnType?: string,
    waitingOnPersonId?: string,
  ): Promise<boolean> {
    const previous = updates[taskId];
    const restorePrevious = () => {
      setUpdates((prev) => {
        const next = { ...prev };
        if (previous) next[taskId] = previous;
        else delete next[taskId];
        return next;
      });
    };

    setUpdates((prev) => ({
      ...prev,
      [taskId]: {
        ...previous,
        id: editId ?? previous?.id,
        choice,
        note,
        canEdit: true,
        waitingOnType: waitingOnType ?? null,
        waitingOnPersonId: waitingOnPersonId ?? null,
      },
    }));

    try {
      const body: Record<string, unknown> = {
        taskId,
        choice,
        note,
        waitingOnType: waitingOnType ?? null,
        waitingOnPersonId: waitingOnPersonId ?? null,
      };
      if (editId) body.editId = editId;
      const res = await fetch("/api/task-updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        restorePrevious();
        const data = await res.json().catch(() => null);
        show(data?.error ?? "Couldn't save update", "danger");
        return false;
      }
      const data = await res.json().catch(() => null);
      setUpdates((prev) => ({
        ...prev,
        [taskId]: {
          ...prev[taskId],
          id: data?.update?.id ?? editId ?? prev[taskId]?.id,
          choice,
          note,
          personId: data?.update?.personId ?? prev[taskId]?.personId,
          canEdit: true,
          waitingOnType: data?.update?.waitingOnType ?? waitingOnType ?? null,
          waitingOnPersonId: data?.update?.waitingOnPersonId ?? waitingOnPersonId ?? null,
        },
      }));
      show("Update saved");
      router.refresh();
      return true;
    } catch {
      restorePrevious();
      show("Couldn't save update. Please try again.", "danger");
      return false;
    }
  }

  async function handleCloseDay() {
    setIsClosing(true);
    setMissingOnClose([]);
    try {
      const res = await fetch("/api/day-close", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setSession((prev) => prev ? { ...prev, dayClosedAt: new Date().toISOString() } : null);
        setSessionState("day_closed");
        show("Day closed. You can now check out.");
      } else {
        if (data.missing) setMissingOnClose(data.missing);
        show(data.message ?? "Couldn't close day", "danger");
      }
    } catch {
      show("Couldn't close day. Please try again.", "danger");
    } finally {
      setIsClosing(false);
    }
  }

  async function handleCheckOut() {
    setCheckingOut(true);
    try {
      const res = await fetch("/api/check-out", { method: "POST" });
      const data = await res.json();
      if (data.success) {
        setSession((prev) => prev ? { ...prev, checkedOutAt: data.checkedOutAt } : null);
        setSessionState("checked_out");
        show("Day complete. Well done.");
      } else {
        if (data.missing) setMissingOnClose(data.missing);
        show(data.message ?? data.error ?? "Couldn't check out", "danger");
      }
    } catch {
      show("Couldn't check out. Please try again.", "danger");
    } finally {
      setCheckingOut(false);
    }
  }

  const [resolving, setResolving] = useState<string | null>(null);

  async function handleResolvePreviousDay(sessionId: string, workDate: string) {
    setResolving(sessionId);
    try {
      const res = await fetch("/api/work-session/resolve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, note: `Resolved ${workDate} on ${new Date().toISOString().slice(0, 10)}` }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        show(data.error ?? "Could not resolve day", "danger");
        return;
      }
      show("Previous day resolved");
      router.refresh();
    } catch {
      show("Could not resolve day", "danger");
    } finally {
      setResolving(null);
    }
  }

  const handleSignOutClick = useCallback(() => {
    if (sessionState === "checked_in") {
      setShowSignOutWarning(true);
    } else {
      const form = document.createElement("form");
      form.method = "POST";
      form.action = "/api/auth/signout";
      document.body.appendChild(form);
      form.submit();
    }
  }, [sessionState]);

  const formattedDate = new Date(`${workDate}T00:00:00`).toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  const updateNeededCount = missingTasks.length;

  return (
    <PageContainer>
      {/* Execution Warning Banner */}
      <DeveloperWarningBanner warnings={escalationWarnings} />

      {/* Sign Out Warning Modal */}
      {showSignOutWarning && (
        <div className="fixed inset-0 z-50 animate-fade-in">
          <div className="absolute inset-0 bg-text/30 backdrop-blur-sm" onClick={() => setShowSignOutWarning(false)} />
          <div className="relative mx-auto mt-[20vh] w-full max-w-md animate-scale-in">
            <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-modal p-6">
              <h3 className="text-lg font-semibold text-text">Your day isn&apos;t closed yet</h3>
              <p className="mt-2 text-sm text-text-muted">
                {needsAction
                  ? `${userName}, ${missingTasks.length} task${missingTasks.length === 1 ? "" : "s"} still need${missingTasks.length === 1 ? "s" : ""} an update before you close your day.`
                  : "Your day is still open. Consider closing it before signing out."}
              </p>
              <div className="mt-4 flex gap-3">
                <Button variant="secondary" onClick={() => setShowSignOutWarning(false)} className="flex-1">
                  Go back
                </Button>
                <form method="POST" action="/api/auth/signout" className="flex-1">
                  <button
                    type="submit"
                    className="flex w-full items-center justify-center rounded-lg border border-warning bg-warning-bg px-4 py-2.5 text-sm font-medium text-warning"
                  >
                    Sign out anyway
                  </button>
                </form>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Previous day not closed warning */}
      {previousUnclosed.length > 0 && sessionState === "not_started" && isWeekday && (
        <div className="mb-6 rounded-lg border border-warning/30 bg-warning-bg p-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-warning" />
            <div>
              <p className="text-sm font-medium text-warning">
                {previousUnclosed.length > 1
                  ? "Your previous workdays weren't closed."
                  : "Yesterday wasn't closed."}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {previousUnclosed.length > 1
                  ? `${previousUnclosed.length} days were left open.`
                  : "Tasks were left without updates."}
              </p>
              <div className="mt-2">
                <Button
                  size="sm"
                  variant="secondary"
                  loading={resolving === previousUnclosed[0].sessionId}
                  onClick={() => handleResolvePreviousDay(previousUnclosed[0].sessionId, previousUnclosed[0].workDate)}
                >
                  Resolve and continue
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="mb-8">
        <p className="text-sm font-medium uppercase tracking-[0.14em] text-text-faint">Today</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight text-text md:text-3xl">
          {greeting}, {userName}
        </h1>
        <p className="mt-1 text-[14px] text-text-muted">{formattedDate}</p>
      </div>

      {/* Session Status Card */}
      <div className="mb-8">
        {sessionState === "not_started" && isWeekday ? (
          <div className="rounded-xl border border-border-subtle bg-surface p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-semibold text-text">Ready to start your day?</h2>
                <p className="mt-1 text-sm text-text-muted">
                  {focusTasks.length > 0
                    ? `${focusTasks.length} task${focusTasks.length === 1 ? "" : "s"} assigned`
                    : "No active tasks assigned"}
                  {commitments.length > 0 && ` · ${commitments.length} commitment${commitments.length === 1 ? "" : "s"}`}
                  {initialUnread > 0 && ` · ${initialUnread} notification${initialUnread === 1 ? "" : "s"}`}
                </p>
              </div>
              <Button size="lg" icon={<LogIn className="h-4 w-4" />} onClick={handleCheckIn} loading={checkingIn}>
                Check In
              </Button>
            </div>
          </div>
        ) : sessionState === "not_started" && !isWeekday ? (
          <div className="rounded-xl border border-border-subtle bg-surface p-6">
            <p className="text-sm text-text-muted">
              It&apos;s a non-working day. You can still check in if you have work due today.
            </p>
            {focusTasks.length > 0 && (
              <Button size="lg" icon={<LogIn className="h-4 w-4" />} onClick={handleCheckIn} loading={checkingIn} className="mt-4">
                Check In
              </Button>
            )}
          </div>
        ) : sessionState === "checked_in" ? (
          <div className="rounded-xl border border-border-subtle bg-surface p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-success-bg">
                  <CheckCircle2 className="h-6 w-6 text-success" />
                </div>
                <div>
                  <p className="text-sm font-medium text-success">Checked in</p>
                  <p className="text-xs text-text-muted">
                    Day started {formatTimer(elapsedMs)} ago
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <p className="font-mono text-lg font-semibold text-text">{formatTimer(elapsedMs)}</p>
                  <p className="text-[11px] text-text-faint">Day running</p>
                </div>
              </div>
            </div>
            {needsAction && (
              <div className="mt-4 rounded-lg bg-warning-bg p-3">
                <p className="text-sm font-medium text-warning">
                  Action required: {updateNeededCount} task{updateNeededCount === 1 ? "" : "s"} still need{updateNeededCount === 1 ? "s" : ""} an update before closing.
                </p>
              </div>
            )}
            {focusTasks.length === 0 && (
              <div className="mt-4 rounded-lg bg-success-bg p-3">
                <p className="text-sm text-success">No active work assigned. You can close your day.</p>
              </div>
            )}
          </div>
        ) : sessionState === "day_closed" ? (
          <div className="rounded-xl border border-border-subtle bg-surface p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-subtle">
                  <CheckCircle2 className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium text-primary">Day closed</p>
                  <p className="text-xs text-text-muted">
                    {accountable.length} task{accountable.length === 1 ? "" : "s"} accounted for
                    {blockedCount > 0 && ` · ${blockedCount} blocked`}
                  </p>
                </div>
              </div>
              <Button
                size="lg"
                icon={<LogOut className="h-4 w-4" />}
                onClick={handleCheckOut}
                loading={checkingOut}
              >
                Check Out
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-border-subtle bg-surface-muted p-6">
            <div className="flex items-center gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-surface">
                <CheckCircle2 className="h-6 w-6 text-text-faint" />
              </div>
              <div>
                <p className="text-sm font-medium text-text">Day complete</p>
                <p className="text-xs text-text-muted">
                  Checked in: {session?.checkedInAt ? new Date(session.checkedInAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }) : "—"}
                  {session?.checkedOutAt && ` · Checked out: ${new Date(session.checkedOutAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true })}`}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Close Day Gating */}
      {sessionState === "checked_in" && missingOnClose.length > 0 && (
        <div className="mb-6 rounded-lg border border-warning/30 bg-warning-bg p-4">
          <p className="text-sm font-medium text-warning">
            You can&apos;t check out yet. Still needs an update:
          </p>
          <div className="mt-2 space-y-1">
            {missingOnClose.map((m) => (
              <button
                key={m.taskId}
                onClick={() => setActiveSheetId(m.taskId)}
                className="flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm text-text hover:bg-surface"
              >
                <ChevronRight className="h-3.5 w-3.5 flex-shrink-0 text-warning" />
                <span className="min-w-0 flex-1 truncate">{m.title}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="grid gap-10 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <section className="min-w-0 space-y-10">
          {/* Your Focus Today */}
          <div>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-text">Your Focus Today</h2>
              {focusTasks.length > 0 && (
                <span className="text-sm text-text-muted">
                  <span className="font-medium text-text">{updatedCount}/{accountable.length}</span> updated
                </span>
              )}
            </div>

            {focusTasks.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center">
                <Sparkles className="mx-auto h-8 w-8 text-text-faint" />
                <p className="mt-3 text-sm font-medium text-text">No active tasks today</p>
                <p className="mt-1 text-xs text-text-muted">
                  When your admin assigns work, it shows up here.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {focusTasks.map((task) => {
                  const update = updates[task.id];
                  return (
                    <TaskCard
                      key={task.id}
                      task={{
                        ...task,
                        hasUpdateToday: isUpdated(task),
                        lastUpdateNote: update?.note || task.lastUpdateNote,
                        lastUpdateChoice: update?.choice ?? task.lastUpdateChoice,
                      }}
                      onUpdate={() => setActiveSheetId(task.id)}
                      onEditUpdate={canEditUpdate(task.id) ? () => setActiveSheetId(task.id) : undefined}
                    />
                  );
                })}
              </div>
            )}
          </div>

          {/* This Week */}
          {weekTasks.length > 0 && (
            <div>
               <h2 className="mb-4 text-lg font-semibold text-text">Planned This Week</h2>
              <Card className="divide-y divide-border-subtle p-0">
                {weekTasks.map((task) => (
                  <div key={task.id} className="flex items-start gap-3 px-5 py-3.5">
                    <span
                      className={cn(
                        "mt-0.5 text-[15px] leading-none",
                        task.status === "completed" ? "text-success"
                          : task.status === "blocked" ? "text-danger"
                            : task.status === "active" ? "text-primary"
                              : "text-text-faint",
                      )}
                    >
                      {task.status === "completed" ? "✓" : task.status === "blocked" ? "●" : task.status === "active" ? "●" : "○"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={cn(
                        "truncate text-[14px] font-medium",
                        task.status === "completed" ? "text-text-muted line-through" : "text-text",
                      )}>
                        {task.title}
                      </p>
                      <p className="mt-0.5 text-[11.5px] text-text-faint">{task.projectName}</p>
                    </div>
                    {task.dueDate && (
                      <span className="text-[11.5px] text-text-muted">
                        {new Date(`${task.dueDate}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })}
                      </span>
                    )}
                  </div>
                ))}
              </Card>
            </div>
          )}
        </section>

        {/* Sidebar */}
        <aside className="min-w-0 space-y-8">
          {/* Day Actions */}
          {sessionState === "checked_in" && (focusTasks.length > 0 || accountable.length === 0) && (
            <div className="rounded-xl border border-border-subtle bg-surface p-5">
              <h3 className="text-sm font-semibold text-text">Close Day</h3>
              <p className="mt-1 text-xs text-text-muted">
                {missingTasks.length === 0
                  ? "All tasks accounted for. You're ready to close."
                  : `${missingTasks.length} task${missingTasks.length === 1 ? "" : "s"} still need updates`}
              </p>
              <Button
                variant="secondary"
                size="sm"
                className="mt-3 w-full"
                disabled={missingTasks.length > 0}
                onClick={handleCloseDay}
                loading={isClosing}
              >
                {missingTasks.length === 0 ? "Close Day" : `${missingTasks.length} updates remaining`}
              </Button>
              {missingTasks.length > 0 && (
                <div className="mt-2 space-y-1">
                  {missingTasks.slice(0, 3).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setActiveSheetId(t.id)}
                      className="flex w-full min-w-0 items-center gap-2 rounded-md px-2 py-1 text-left text-xs text-text-muted hover:bg-surface-muted"
                    >
                      <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full bg-warning" />
                      <span className="min-w-0 flex-1 truncate">{t.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Commitments */}
          <section>
            <h3 className="mb-3 text-sm font-semibold text-text">Open Commitments</h3>
            {commitments.length === 0 ? (
              <p className="text-xs text-text-muted">No open commitments.</p>
            ) : (
              <div className="space-y-3">
                {commitments.map((c) => (
                  <Card key={c.id} className="p-4">
                    <p className="text-xs font-medium text-text-faint">{c.projectName}</p>
                    <p className="mt-1 text-sm text-text">{c.text}</p>
                    {c.dueAt && <p className="mt-1 text-xs text-text-muted">Due {new Date(c.dueAt).toLocaleDateString()}</p>}
                  </Card>
                ))}
              </div>
            )}
          </section>

          {/* Sign Out */}
          {sessionState === "checked_in" && (
            <button
              onClick={handleSignOutClick}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm text-text-muted hover:bg-surface-muted hover:text-text"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          )}
        </aside>
      </div>

      {/* Task Update Sheet */}
      {activeSheet && (
        <TaskUpdateSheet
          open={!!activeSheet}
          onClose={closeUpdateSheet}
          taskTitle={activeSheet.title}
          projectName={activeSheet.projectName}
          hasOpenBlocker={!!activeSheet.openBlocker}
          hasOpenCommitment={commitments.some((c) => c.projectName === activeSheet.projectName)}
          people={people}
          taskId={activeSheet.id}
          existingUpdate={existingUpdate}
          onSubmit={async (choice, note, waitingOnType, waitingOnPersonId) => {
            return handleUpdate(
              activeSheet.id,
              choice,
              note,
              existingUpdate?.id,
              waitingOnType,
              waitingOnPersonId,
            );
          }}
          onUploadAttachment={async (file) => {
            const formData = new FormData();
            formData.append("file", file);
            const res = await fetch(`/api/tasks/${activeSheet.id}/attachments`, {
              method: "POST",
              body: formData,
            });
            if (!res.ok) throw new Error("Upload failed");
          }}
        />
      )}
    </PageContainer>
  );
}
