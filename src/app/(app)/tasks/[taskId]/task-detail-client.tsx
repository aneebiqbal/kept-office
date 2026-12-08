"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import { CalendarDays, Upload, FileText, Shield } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { TaskUpdateSheet, type UpdateChoiceValue } from "@/components/task/task-update-sheet";
import { ReassignSheet } from "@/components/task/reassign-sheet";
import { SendToQASheet } from "@/components/task/send-to-qa-sheet";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { canShowTaskUpdateAction } from "@/lib/task-update-visibility";

interface TaskDetail {
  id: string;
  title: string;
  context: string | null;
  priority: string;
  status: string;
  dueDate: string | null;
  plannedWeek: string | null;
  checklist: Array<{ id: string; text: string; done: boolean }>;
  source: string | null;
  requiresDailyUpdate: boolean;
  seenAt: string | null;
  acknowledgedAt: string | null;
  startedAt: string | null;
  submittedAt: string | null;
  acknowledgementRequired: boolean;
}

interface QaTaskDetails {
  id: string;
  status: "pending" | "in_progress" | "changes_requested" | "passed" | "cancelled";
  message: string;
  deadlineAt: string | null;
  startedAt: string | null;
  changesRequestedAt: string | null;
  assigneeName: string;
  changesNote: string | null;
}

const QA_STATUS_STYLES: Record<QaTaskDetails["status"], { label: string; tone: "neutral" | "info" | "warning" | "danger" | "success" }> = {
  pending: { label: "Needs QA", tone: "warning" },
  in_progress: { label: "In QA", tone: "info" },
  changes_requested: { label: "Changes requested", tone: "danger" },
  passed: { label: "Passed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

interface TaskDetailClientProps {
  task: TaskDetail;
  project: { id: string; name: string };
  assigneeName: string;
  creatorName: string | null;
  hasUpdateToday: boolean;
  todayUpdate: {
    id: string;
    choice: UpdateChoiceValue;
    note: string;
    canEdit: boolean;
    waitingOnType: string | null;
    waitingOnPersonId: string | null;
  } | null;
  canManage: boolean;
  canAssignQa?: boolean;
  qaTask?: QaTaskDetails | null;
  canActOnQa?: boolean;
  people: Array<{ id: string; name: string; role?: string }>;
  projectId: string;
  assigneeId: string;
  updates: Array<{ id: string; choice: string; note: string | null; workDate: string }>;
  relatedMessages: Array<{ id: string; text: string; occurredAt: string }>;
  knowledgeLinks: Array<{ id: string; label: string; url: string | null; kind: string }>;
  activity: Array<{ id: string; label: string; occurredAt: string }>;
  attachments: Array<{ id: string; fileName: string; fileSize: number; fileType: string; uploadedBy: string; createdAt: string }>;
}

export function TaskDetailClient({
  task,
  project,
  assigneeName,
  creatorName,
  hasUpdateToday,
  todayUpdate,
  canManage,
  canAssignQa = false,
  qaTask,
  canActOnQa = false,
  people,
  projectId,
  assigneeId,
  attachments: initialAttachments,
}: TaskDetailClientProps) {
  const router = useRouter();
  const [attachments] = useState(initialAttachments);
  const { show } = useToast();
  const [updateOpen, setUpdateOpen] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [qaOpen, setQaOpen] = useState(false);
  const [changesOpen, setChangesOpen] = useState(false);
  const [changesNote, setChangesNote] = useState("");
  const [qaBusy, setQaBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const canEditTodayUpdate = todayUpdate?.canEdit === true;
  const canShowUpdateAction = canShowTaskUpdateAction(task.status, canEditTodayUpdate);

  useEffect(() => {
    fetch(`/api/tasks/${task.id}/seen`, { method: "POST" }).catch(() => {});
  }, [task.id]);

  async function handleAction(action: string, extra?: Record<string, unknown>) {
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...extra }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.error ?? "Action failed", "danger");
        return;
      }
      show("Done");
      router.refresh();
    } catch {
      show("Action failed", "danger");
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdate(
    choice: UpdateChoiceValue,
    note: string,
    waitingOnType?: string,
    waitingOnPersonId?: string,
  ): Promise<boolean> {
    try {
      const body: Record<string, unknown> = {
        taskId: task.id,
        choice,
        note,
        waitingOnType: waitingOnType ?? null,
        waitingOnPersonId: waitingOnPersonId ?? null,
      };
      if (todayUpdate?.id) body.editId = todayUpdate.id;
      const res = await fetch("/api/task-updates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        show(data?.error ?? "Could not save update", "danger");
        return false;
      }
      show("Update saved");
      router.refresh();
      return true;
    } catch {
      show("Could not save update", "danger");
      return false;
    }
  }

  async function toggleChecklistItem(itemId: string, done: boolean) {
    await handleAction("toggle_checklist_item", { itemId, done });
  }

  async function handleQaAction(status: string, note?: string) {
    if (!qaTask) return;
    setQaBusy(true);
    try {
      const res = await fetch(`/api/qa-tasks/${qaTask.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, note }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        show(data?.error ?? "Could not update QA", "danger");
        return;
      }
      show(
        status === "passed"
          ? "QA passed"
          : status === "changes_requested"
            ? "Changes requested"
            : status === "cancelled"
              ? "QA cancelled"
              : "Testing started",
      );
      setChangesOpen(false);
      setChangesNote("");
      router.refresh();
    } catch {
      show("Could not update QA", "danger");
    } finally {
      setQaBusy(false);
    }
  }

  return (
    <>
      <Card className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-text-faint">{project.name}</p>
              {task.source === "client_message" && <Badge tone="info">From client message</Badge>}
              {task.source === "weekly_plan" && <Badge tone="neutral">Weekly plan</Badge>}
            </div>
            <h1 className="mt-1.5 text-xl font-semibold leading-snug text-text md:text-2xl">{task.title}</h1>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <StatusBadge status={task.status} />
              {task.priority !== "normal" && (
                <Badge tone={task.priority === "urgent" ? "danger" : "warning"}>
                  {task.priority === "urgent" ? "Urgent" : "High"}
                </Badge>
              )}
              <span className="text-[13px] text-text-muted">{assigneeName}</span>
              {task.dueDate && (
                <span className="inline-flex items-center gap-1.5 text-[13px] text-text-muted">
                  <CalendarDays className="h-3.5 w-3.5" />
                  Due {new Date(`${task.dueDate}T00:00:00`).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric", timeZone: "UTC" })}
                </span>
              )}
              {creatorName && <span className="text-[12px] text-text-faint">created by {creatorName}</span>}
            </div>

            {task.acknowledgementRequired && !task.acknowledgedAt && (
              <button
                onClick={async () => {
                  await fetch(`/api/tasks/${task.id}/acknowledge`, { method: "POST" });
                  router.refresh();
                }}
                className="mt-2 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-white hover:bg-primary/90"
              >
                Acknowledge Task
              </button>
            )}
            {task.acknowledgedAt && (
              <p className="mt-2 text-xs text-text-faint">
                Acknowledged {new Date(task.acknowledgedAt).toLocaleString()}
              </p>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {canShowUpdateAction && (
              <Button onClick={() => setUpdateOpen(true)} disabled={hasUpdateToday && !canEditTodayUpdate}>
                {hasUpdateToday ? (canEditTodayUpdate ? "Edit today's update" : "Updated today") : "Update"}
              </Button>
            )}
            {canManage && (
              <>
                <Button variant="secondary" onClick={() => setReassignOpen(true)}>
                  Reassign
                </Button>
                {task.status !== "completed" && (
                  <Button variant="secondary" loading={busy} onClick={() => handleAction("complete")}>
                    Complete
                  </Button>
                )}
                {task.status !== "cancelled" && task.status !== "completed" && (
                  <Button variant="ghost" loading={busy} onClick={() => handleAction("cancel")}>
                    Cancel
                  </Button>
                )}
                {task.status === "completed" && (
                  <Button variant="ghost" loading={busy} onClick={() => handleAction("reopen")}>
                    Reopen
                  </Button>
                )}
              </>
            )}
            {canAssignQa && task.status !== "cancelled" && (
              <Button variant="secondary" icon={<Shield className="h-3.5 w-3.5" />} onClick={() => setQaOpen(true)}>
                Send to QA
              </Button>
            )}
          </div>
        </div>

        {task.context && (
          <div className="mt-5 rounded-xl bg-surface-muted px-4 py-3">
            <p className="text-[13.5px] leading-relaxed text-text-secondary">{task.context}</p>
          </div>
        )}

        {task.checklist.length > 0 && (
          <div className="mt-5">
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">Checklist</p>
            <div className="space-y-1.5">
              {task.checklist.map((item) => (
                <button
                  key={item.id}
                  onClick={() => toggleChecklistItem(item.id, !item.done)}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left hover:bg-surface-muted"
                >
                  <span
                    className={cn(
                      "flex h-4 w-4 items-center justify-center rounded border text-[10px]",
                      item.done ? "border-success bg-success-bg text-success" : "border-border-strong text-transparent",
                    )}
                  >
                    ✓
                  </span>
                  <span className={cn("text-[13.5px]", item.done ? "text-text-muted line-through" : "text-text")}>
                    {item.text}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </Card>

      {qaTask && (
        <Card className="mt-6 p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">QA</p>
              <p className="mt-1 text-[13px] text-text-muted">Tested by {qaTask.assigneeName}</p>
            </div>
            <Badge tone={QA_STATUS_STYLES[qaTask.status].tone}>
              {QA_STATUS_STYLES[qaTask.status].label}
            </Badge>
          </div>

          <p className="mt-3 text-[13.5px] leading-relaxed text-text-secondary">“{qaTask.message}”</p>

          {qaTask.status === "changes_requested" && qaTask.changesNote && (
            <p className="mt-2 rounded-md bg-warning-bg px-3 py-2 text-[12.5px] text-warning">
              Changes requested: {qaTask.changesNote}
            </p>
          )}
          {qaTask.status === "passed" && task.status !== "completed" && (
            <p className="mt-2 rounded-md bg-success-bg px-3 py-2 text-[12.5px] text-success">
              QA passed. Mark the task complete when you&apos;re ready.
            </p>
          )}
          {qaTask.deadlineAt && (
            <p className="mt-2 text-[12px] text-text-faint">
              QA deadline {new Date(qaTask.deadlineAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </p>
          )}

          {canActOnQa && (
            <div className="mt-4 flex flex-wrap gap-2">
              {qaTask.status === "pending" && (
                <Button variant="secondary" loading={qaBusy} onClick={() => handleQaAction("in_progress")}>
                  Start testing
                </Button>
              )}
              {qaTask.status === "in_progress" && (
                <>
                  <Button variant="primary" loading={qaBusy} onClick={() => handleQaAction("passed")}>
                    Pass
                  </Button>
                  <Button variant="secondary" onClick={() => setChangesOpen(true)}>
                    Request changes
                  </Button>
                </>
              )}
              {(qaTask.status === "pending" || qaTask.status === "in_progress") && (
                <Button variant="ghost" loading={qaBusy} onClick={() => handleQaAction("cancelled")}>
                  Cancel QA
                </Button>
              )}
            </div>
          )}

          {qaTask.status === "changes_requested" && canAssignQa && (
            <div className="mt-4">
              <Button
                variant="secondary"
                icon={<Shield className="h-3.5 w-3.5" />}
                onClick={() => setQaOpen(true)}
              >
                Send to QA again
              </Button>
            </div>
          )}
        </Card>
      )}

      {/* Attachments */}
      <div className="mt-6">
        <div className="flex items-center justify-between">
          <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">Attachments</p>
          <label className="flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs text-text-muted hover:bg-surface-muted">
            <Upload className="h-3 w-3" />
            Upload
            <input
              type="file"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const formData = new FormData();
                formData.append("file", file);
                try {
                  const res = await fetch(`/api/tasks/${task.id}/attachments`, {
                    method: "POST",
                    body: formData,
                  });
                  if (res.ok) {
                    show("File uploaded");
                    router.refresh();
                  } else {
                    show("Upload failed", "danger");
                  }
                } catch {
                  show("Upload failed", "danger");
                }
              }}
            />
          </label>
        </div>
        {attachments.length > 0 && (
          <div className="mt-2 space-y-1.5">
            {attachments.map((a) => (
              <div key={a.id} className="flex items-center gap-2 rounded-lg bg-surface-muted px-3 py-2">
                <FileText className="h-4 w-4 flex-shrink-0 text-text-muted" />
                <div className="min-w-0 flex-1">
                  <a
                    href={`/api/tasks/${task.id}/attachments/download?id=${a.id}`}
                    className="text-[13px] text-primary hover:underline truncate block"
                  >
                    {a.fileName}
                  </a>
                  <p className="text-[11px] text-text-faint">{(a.fileSize / 1024).toFixed(1)} KB</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <TaskUpdateSheet
        open={updateOpen}
        onClose={() => setUpdateOpen(false)}
        taskTitle={task.title}
        projectName={project.name}
        hasOpenBlocker={task.status === "blocked"}
        hasOpenCommitment={false}
        people={people}
        taskId={task.id}
        existingUpdate={todayUpdate}
        onSubmit={async (choice, note, waitingOnType, waitingOnPersonId) => {
          return handleUpdate(choice, note, waitingOnType, waitingOnPersonId);
        }}
        onUploadAttachment={async (file) => {
          const formData = new FormData();
          formData.append("file", file);
          const res = await fetch(`/api/tasks/${task.id}/attachments`, {
            method: "POST",
            body: formData,
          });
          if (!res.ok) throw new Error("Upload failed");
        }}
      />

      <ReassignSheet
        open={reassignOpen}
        onClose={() => setReassignOpen(false)}
        taskId={task.id}
        taskTitle={task.title}
        currentAssigneeId={assigneeId}
        people={people}
        onReassigned={() => router.refresh()}
      />

      <SendToQASheet
        open={qaOpen}
        onClose={() => setQaOpen(false)}
        taskId={task.id}
        taskTitle={task.title}
        projectName={project.name}
        projectId={projectId}
        qaPeople={people.filter((p) => p.role === "qa" || p.role === "admin" || p.role === "team_lead" || p.role === "owner" || p.role === "manager")}
        onSent={() => router.refresh()}
      />

      <Sheet
        open={changesOpen}
        onClose={() => {
          setChangesOpen(false);
          setChangesNote("");
        }}
        title="Request changes"
        description="Explain what needs to be fixed before this can pass QA."
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setChangesOpen(false);
                setChangesNote("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!changesNote.trim() || qaBusy}
              loading={qaBusy}
              onClick={() => handleQaAction("changes_requested", changesNote.trim())}
            >
              Request changes
            </Button>
          </>
        }
      >
        <FormField label="What needs to change?" htmlFor="qa-changes-note">
          <Textarea
            id="qa-changes-note"
            value={changesNote}
            onChange={(e) => setChangesNote(e.target.value)}
            rows={4}
            placeholder="Describe the failure, steps to reproduce, or what “done” should look like."
          />
        </FormField>
      </Sheet>
    </>
  );
}
