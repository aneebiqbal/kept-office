import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { can, isManager } from "@/application/authorization";
import { canSeeProject, seesAllOrgProjects } from "@/application/project-visibility";
import Link from "next/link";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { formatEventType } from "@/lib/events/format-event";
import { formatDateTime } from "@/lib/dates";
import { Card, CardHeader, CardContent } from "@/components/ui/card";
import { StatusBadge, Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { PageContainer } from "@/components/ui/page-container";
import { TaskDetailClient } from "./task-detail-client";

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const { taskId } = await params;
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  const orgId = authUser.organization.id;

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;

    const task = await repositories.tasks.getById(taskId);
    if (!task || task.orgId !== orgId) notFound();

    const project = await repositories.projects.getById(task.projectId);
    if (!project) notFound();

    // Enforce project-level visibility: developers only see assigned projects
    const canManage = isManager(authUser.person);
    const isAssignee = task.assignedTo === authUser.person.id;
    const hasProjectAccess = await canSeeProject(repositories, {
      id: authUser.person.id,
      role: authUser.person.role,
      orgId,
    }, project);
    if (!canManage && !isAssignee && !hasProjectAccess) {
      notFound();
    }

    const person = authUser.person;
    let canAssignQa = can(person, "task:assign_qa") || isAssignee;
    if (!canAssignQa) {
      try {
        const assignments = await repositories.projectAssignments.getByPerson(person.id);
        canAssignQa = assignments.some((a) => a.projectId === project.id);
      } catch {
        canAssignQa = false;
      }
    }

    const state = await repositories.tasks.getState(taskId);
    const assignee = await repositories.people.getById(task.assignedTo);
    const creator = task.createdBy ? await repositories.people.getById(task.createdBy) : null;
    const updates = await repositories.taskUpdates.getByTaskId(taskId);
    const links = await repositories.taskContextLinks.getByTask(taskId);
    const events = await repositories.events.getByProject(task.projectId, 30);
    const taskEvents = events.filter((e) => e.taskId === taskId).slice(0, 10);

    const qaTasksForTask = await repositories.qaTasks.getBySourceTask(taskId);
    const activeQaTask = qaTasksForTask
      .filter((q) => q.status !== "cancelled" && q.status !== "passed")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    const passedQaTask = qaTasksForTask
      .filter((q) => q.status === "passed")
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
    const qaTask = activeQaTask ?? passedQaTask ?? null;

    let qaAssigneeName = "Unknown";
    let canActOnQa = false;
    if (qaTask) {
      const qaAssignee = await repositories.people.getById(qaTask.assignedTo);
      qaAssigneeName = qaAssignee?.name ?? "Unknown";
      canActOnQa =
        qaTask.assignedTo === authUser.person.id ||
        qaTask.createdBy === authUser.person.id ||
        seesAllOrgProjects(authUser.person);
    }

    const changesRequestedEvent = events
      .filter((e) => e.taskId === taskId && e.eventType === "QA_CHANGES_REQUESTED")
      .sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())[0];
    const changesNote = changesRequestedEvent?.payload?.note;
    const qaChangesNote = typeof changesNote === "string" ? changesNote : null;

    const workDate = new Date().toISOString().slice(0, 10);
    const todayUpdate = await repositories.taskUpdates.getByTaskAndDate(taskId, workDate);

    const relatedMessages = await Promise.all(
      links.filter((l) => l.kind === "client_message" && l.targetId).map(async (l) => {
        const message = await repositories.messages.getById(l.targetId!);
        return message ? { id: message.id, text: message.text, occurredAt: message.occurredAt.toISOString() } : null;
      }),
    );

    const knowledgeLinks = links.filter((l) => l.kind === "knowledge" || l.kind === "url" || l.kind === "pr" || l.kind === "fact");

    const people = (await repositories.people.getByOrgId(orgId))
      .filter((p) => p.active)
      .map((p) => ({ id: p.id, name: p.name, role: p.role }));

    const attachmentList = await repositories.taskAttachments.getByTaskId(taskId);
    const uploaderIds = [...new Set(attachmentList.map((a) => a.uploadedBy))];
    const uploaders = await repositories.people.getByIds(uploaderIds);
    const attachments = attachmentList.map((a) => ({
      id: a.id,
      fileName: a.fileName,
      fileSize: a.fileSize,
      fileType: a.fileType,
      uploadedBy: uploaders.get(a.uploadedBy)?.name ?? "Unknown",
      createdAt: a.createdAt.toISOString(),
    }));

    const tz = authUser.organization.timezone;

    return (
      <PageContainer>
        <Link
          href={`/projects/${task.projectId}/work`}
          className="mb-4 inline-flex items-center gap-1.5 text-sm text-text-muted hover:text-text"
        >
          ← Back to {project.name}
        </Link>

        <TaskDetailClient
          task={{
            id: task.id,
            title: task.title,
            context: task.context,
            priority: task.priority,
            status: state?.status ?? "active",
            dueDate: task.dueDate,
            plannedWeek: task.plannedWeek,
            checklist: task.checklist,
            source: task.source,
            requiresDailyUpdate: task.requiresDailyUpdate,
            seenAt: task.seenAt?.toISOString() ?? null,
            acknowledgedAt: task.acknowledgedAt?.toISOString() ?? null,
            startedAt: task.startedAt?.toISOString() ?? null,
            submittedAt: task.submittedAt?.toISOString() ?? null,
            acknowledgementRequired: task.acknowledgementRequired ?? false,
          }}
          project={{ id: project.id, name: project.name }}
          assigneeName={assignee?.name ?? "Unknown"}
          creatorName={creator?.name ?? null}
          hasUpdateToday={!!todayUpdate}
          todayUpdate={todayUpdate ? {
            id: todayUpdate.id,
            choice: todayUpdate.choice,
            note: todayUpdate.note ?? "",
            canEdit: todayUpdate.personId === authUser.person.id || canManage,
            waitingOnType: todayUpdate.waitingOnType ?? null,
            waitingOnPersonId: todayUpdate.waitingOnPersonId ?? null,
          } : null}
          canManage={canManage}
          canAssignQa={canAssignQa}
          qaTask={qaTask ? {
            id: qaTask.id,
            status: qaTask.status,
            message: qaTask.message,
            deadlineAt: qaTask.deadlineAt?.toISOString() ?? null,
            startedAt: qaTask.startedAt?.toISOString() ?? null,
            changesRequestedAt: qaTask.changesRequestedAt?.toISOString() ?? null,
            assigneeName: qaAssigneeName,
            changesNote: qaChangesNote,
          } : null}
          canActOnQa={canActOnQa}
           people={people}
           projectId={project.id}
          updates={updates.map((u) => ({
            id: u.id,
            choice: u.choice,
            note: u.note,
            workDate: u.workDate,
          }))}
          relatedMessages={relatedMessages.filter(Boolean) as Array<{ id: string; text: string; occurredAt: string }>}
          knowledgeLinks={knowledgeLinks.map((l) => ({ id: l.id, label: l.label, url: l.url, kind: l.kind }))}
          activity={taskEvents.map((e) => ({
            id: e.id,
            label: formatEventType(e.eventType),
            occurredAt: formatDateTime(e.occurredAt, tz),
          }))}
          assigneeId={task.assignedTo}
          attachments={attachments}
        />

        <div className="mt-8 grid gap-6 xl:grid-cols-2">
          <Card>
            <CardHeader>Recent updates</CardHeader>
            <CardContent className="space-y-3 p-0 divide-y divide-border-subtle">
              {updates.length === 0 ? (
                <p className="p-5 text-sm text-text-muted">No updates yet.</p>
              ) : (
                updates.slice(0, 8).map((u) => (
                  <div key={u.id} className="px-5 py-3">
                    <div className="flex items-center justify-between">
                      <StatusBadge status={u.choice === "progress" ? "active" : u.choice === "blocked" ? "blocked" : u.choice === "completed" ? "completed" : "planned"} />
                      <span className="text-[11.5px] text-text-faint">{u.workDate}</span>
                    </div>
                    {u.note && <p className="mt-1.5 text-[13.5px] leading-relaxed text-text-secondary">{u.note}</p>}
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card>
              <CardHeader>Related client messages</CardHeader>
              <CardContent className="space-y-3 p-0 divide-y divide-border-subtle">
                {relatedMessages.filter(Boolean).length === 0 ? (
                  <p className="p-5 text-sm text-text-muted">No client messages linked to this task.</p>
                ) : (
                  (relatedMessages.filter(Boolean) as NonNullable<typeof relatedMessages[number]>[]).map((m) => (
                    <div key={m.id} className="px-5 py-3">
                      <p className="text-[13.5px] leading-relaxed text-text-secondary">{m.text.slice(0, 240)}</p>
                      <p className="mt-1 text-[11.5px] text-text-faint">{formatDateTime(new Date(m.occurredAt), tz)}</p>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>Relevant project context</CardHeader>
              <CardContent className="space-y-2">
                {knowledgeLinks.length === 0 ? (
                  <p className="text-sm text-text-muted">No linked knowledge.</p>
                ) : (
                  knowledgeLinks.map((l) => (
                    <div key={l.id} className="flex items-center gap-2 text-[13.5px] text-text-secondary">
                      <Badge tone="neutral">{l.kind === "pr" ? "PR" : l.kind === "url" ? "Link" : "Knowledge"}</Badge>
                      {l.url ? (
                        <a href={l.url} target="_blank" rel="noreferrer" className="text-primary hover:underline">{l.label}</a>
                      ) : (
                        <span>{l.label}</span>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>Activity</CardHeader>
              <CardContent className="space-y-2.5">
                {taskEvents.length === 0 ? (
                  <p className="text-sm text-text-muted">No activity yet.</p>
                ) : (
                  taskEvents.map((e) => (
                    <div key={e.id} className="flex items-center justify-between text-[13px]">
                      <span className="text-text-secondary">{formatEventType(e.eventType)}</span>
                      <span className="text-[11.5px] text-text-faint">{formatDateTime(e.occurredAt, tz)}</span>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-2 text-[12px] text-text-faint">
          <Avatar name={assignee?.name ?? "?"} size="sm" />
          Assigned to {assignee?.name ?? "Unknown"}
          {creator && ` · created by ${creator.name}`}
          {task.source === "client_message" && " · from a client message"}
        </div>
      </PageContainer>
    );
  });
}
