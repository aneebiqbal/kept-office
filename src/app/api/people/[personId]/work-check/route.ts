import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";

export async function GET(_request: Request, { params }: { params: Promise<{ personId: string }> }) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!can(authUser.person, "people:manage")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  const { personId } = await params;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const { repositories } = container;

      const person = await repositories.people.getById(personId);
      if (!person || person.orgId !== orgId) {
        return NextResponse.json({ error: "Person not found" }, { status: 404 });
      }

      const [allTasks, assignments, openCommitments, qaAssigned, qaCreated] = await Promise.all([
        repositories.tasks.getByAssignee(personId),
        repositories.projectAssignments.getByPerson(personId),
        repositories.commitments.getByOwnerId(personId),
        repositories.qaTasks.getByAssignee(personId),
        repositories.qaTasks.getByOrg(orgId),
      ]);

      const taskStates = await repositories.tasks.getStatesByTaskIds(allTasks.map((t) => t.id));
      const activeTasks = allTasks.filter((t) => {
        const status = taskStates.get(t.id)?.status ?? "active";
        return status === "active" || status === "blocked" || status === "planned";
      });

      const openCommitmentsFiltered = openCommitments.filter((c) => c.status === "open");
      const activeQa = qaAssigned.filter((q) => q.status === "pending" || q.status === "in_progress");
      const pendingQaReview = qaCreated.filter(
        (q) => q.createdBy === personId && (q.status === "pending" || q.status === "in_progress"),
      );

      const projectMap = await repositories.projects.getByIds(
        [...new Set(assignments.map((a) => a.projectId))],
      );

      const hasActiveWork =
        activeTasks.length > 0 ||
        assignments.length > 0 ||
        openCommitmentsFiltered.length > 0 ||
        activeQa.length > 0 ||
        pendingQaReview.length > 0;

      return NextResponse.json({
        person: { id: person.id, name: person.name, role: person.role },
        hasActiveWork,
        summary: {
          activeTasks: activeTasks.length,
          projectAssignments: assignments.length,
          openCommitments: openCommitmentsFiltered.length,
          qaAssigned: activeQa.length,
          qaPendingReview: pendingQaReview.length,
        },
        details: {
          tasks: activeTasks.map((t) => ({ id: t.id, title: t.title, projectId: t.projectId })),
          projects: assignments.map((a) => ({
            id: a.projectId,
            role: a.role,
            name: projectMap.get(a.projectId)?.name ?? "Unknown",
          })),
          commitments: openCommitmentsFiltered.map((c) => ({ id: c.id, text: c.text, dueAt: c.dueAt })),
          qaWork: activeQa.map((q) => ({ id: q.id, projectId: q.projectId })),
        },
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to load work check" },
        { status: 500 },
      );
    }
  });
}
