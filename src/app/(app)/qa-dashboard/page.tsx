import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { PageContainer } from "@/components/ui/page-container";
import Link from "next/link";
import { CheckCircle2, Clock, Play, RotateCcw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default async function QADashboardPage() {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  const qaRoles = ["qa", "owner", "ceo", "admin", "manager", "team_lead"];
  if (!qaRoles.includes(authUser.person.role)) {
    notFound();
  }

  const orgId = authUser.organization.id;

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;

    const isTeamLead = authUser.person.role === "team_lead" || authUser.person.role === "owner" || authUser.person.role === "admin" || authUser.person.role === "manager";
    const qaTasks = isTeamLead
      ? await repositories.qaTasks.getByOrg(orgId)
      : await repositories.qaTasks.getByAssignee(authUser.person.id);

    const enrichedQaTasks = await Promise.all(
      qaTasks.map(async (qaTask) => {
        const project = await repositories.projects.getById(qaTask.projectId);
        const sourceTask = await repositories.tasks.getById(qaTask.sourceTaskId);
        const creator = await repositories.people.getById(qaTask.createdBy);
        const assignee = await repositories.people.getById(qaTask.assignedTo);
        return {
          ...qaTask,
          projectName: project?.name ?? "Unknown",
          sourceTaskTitle: sourceTask?.title ?? "Unknown",
          creatorName: creator?.name ?? "Unknown",
          assigneeName: assignee?.name ?? "Unknown",
        };
      }),
    );

    const pending = enrichedQaTasks.filter((t) => t.status === "pending");
    const inProgress = enrichedQaTasks.filter((t) => t.status === "in_progress");
    const changesRequested = enrichedQaTasks.filter((t) => t.status === "changes_requested");
    const passed = enrichedQaTasks.filter((t) => t.status === "passed");

    return (
      <PageContainer>
        <div className="mb-8">
          <h1 className="text-2xl font-semibold tracking-tight text-text md:text-3xl">Q/A</h1>
          <p className="mt-1.5 text-[15px] text-text-muted">
            {isTeamLead
              ? "All QA assignments — track progress, see who is testing what."
              : "Your QA assignments — test, review, pass or request changes."}
          </p>
        </div>

        {/* Stats */}
        <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-warning-bg">
                <Clock className="h-5 w-5 text-warning" />
              </div>
              <div>
                <p className="text-2xl font-semibold text-text">{pending.length}</p>
                <p className="text-xs text-text-muted">Needs QA</p>
              </div>
            </div>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-subtle">
                <Play className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-semibold text-text">{inProgress.length}</p>
                <p className="text-xs text-text-muted">In Progress</p>
              </div>
            </div>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-danger-bg">
                <RotateCcw className="h-5 w-5 text-danger" />
              </div>
              <div>
                <p className="text-2xl font-semibold text-text">{changesRequested.length}</p>
                <p className="text-xs text-text-muted">Changes Requested</p>
              </div>
            </div>
          </Card>
          <Card className="p-5">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-success-bg">
                <CheckCircle2 className="h-5 w-5 text-success" />
              </div>
              <div>
                <p className="text-2xl font-semibold text-text">{passed.length}</p>
                <p className="text-xs text-text-muted">Passed</p>
              </div>
            </div>
          </Card>
        </div>

        {/* Needs QA */}
        {pending.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-4 text-lg font-semibold text-text">Needs QA ({pending.length})</h2>
            <div className="space-y-2">
              {pending.map((qaTask) => (
                <Link key={qaTask.id} href={`/tasks/${qaTask.sourceTaskId}`} className="block">
                  <Card interactive className="p-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-text">{qaTask.sourceTaskTitle}</p>
                        <p className="mt-0.5 text-xs text-text-muted">
                          {qaTask.projectName} · From {qaTask.creatorName}
                          {isTeamLead && <> · QA: {qaTask.assigneeName}</>}
                        </p>
                        {qaTask.message && (
                          <p className="mt-1 text-xs text-text-faint truncate">{qaTask.message}</p>
                        )}
                        {qaTask.reasonNotStarted && (
                          <p className="mt-1 text-xs text-warning">
                            Reason not started: {qaTask.reasonNotStarted}
                          </p>
                        )}
                        {qaTask.deadlineAt && (
                          <p className="mt-1 text-xs text-warning">
                            Due {new Date(qaTask.deadlineAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          </p>
                        )}
                        {isTeamLead && !qaTask.startedAt && !qaTask.reasonNotStarted && (
                          <p className="mt-1 text-xs text-text-faint italic">QA has not started yet — no reason logged</p>
                        )}
                      </div>
                      <Badge tone="warning">Start QA</Badge>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* In Progress */}
        {inProgress.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-4 text-lg font-semibold text-text">In Progress ({inProgress.length})</h2>
            <div className="space-y-2">
              {inProgress.map((qaTask) => (
                <Link key={qaTask.id} href={`/tasks/${qaTask.sourceTaskId}`} className="block">
                  <Card interactive className="p-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-text">{qaTask.sourceTaskTitle}</p>
                        <p className="mt-0.5 text-xs text-text-muted">
                          {qaTask.projectName} · From {qaTask.creatorName}
                          {isTeamLead && <> · QA: {qaTask.assigneeName}</>}
                        </p>
                        {qaTask.startedAt && isTeamLead && (
                          <p className="mt-1 text-xs text-text-faint">
                            Started {new Date(qaTask.startedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                          </p>
                        )}
                      </div>
                      <Badge tone="primary">Testing</Badge>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Changes Requested */}
        {changesRequested.length > 0 && (
          <section className="mb-8">
            <h2 className="mb-4 text-lg font-semibold text-text">Changes Requested</h2>
            <div className="space-y-2">
              {changesRequested.map((qaTask) => (
                <Link key={qaTask.id} href={`/tasks/${qaTask.sourceTaskId}`} className="block">
                  <Card interactive className="p-4">
                    <div className="flex items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-text">{qaTask.sourceTaskTitle}</p>
                        <p className="mt-0.5 text-xs text-text-muted">{qaTask.projectName}</p>
                      </div>
                      <Badge tone="danger">Changes Requested</Badge>
                    </div>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Empty state */}
        {pending.length === 0 && inProgress.length === 0 && changesRequested.length === 0 && (
          <Card className="p-8 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
            <p className="mt-3 text-sm font-medium text-text">Nothing to test</p>
            <p className="mt-1 text-xs text-text-muted">
              When someone sends work to QA, it will appear here.
            </p>
          </Card>
        )}
      </PageContainer>
    );
  });
}
