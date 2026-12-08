import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { getWorkDate } from "@/lib/dates";
import { can } from "@/application/authorization";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const body = await request.json();
      const { taskId, choice, note, waitingOnType, waitingOnPersonId, editId } = body;

      if (!taskId || !choice) {
        return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
      }
      if (!["progress", "blocked", "no_activity", "completed"].includes(choice)) {
        return NextResponse.json({ error: "Invalid choice" }, { status: 400 });
      }

      if (choice === "no_activity" && !note?.trim()) {
        return NextResponse.json({ error: "Please add a short reason for no activity." }, { status: 400 });
      }
      if (choice === "blocked" && !note?.trim()) {
        return NextResponse.json({ error: "Add a blocker note before saving." }, { status: 400 });
      }
      if (choice === "blocked" && waitingOnType === "team_member" && !waitingOnPersonId) {
        return NextResponse.json({ error: "Select the team member you're waiting on." }, { status: 400 });
      }

      const { repositories, applicationService } = container;

      const task = await repositories.tasks.getById(taskId);
      if (!task || task.orgId !== orgId) {
        return NextResponse.json({ error: "Task not found" }, { status: 404 });
      }

      if (!can(authUser.person, "task:edit_any") && task.assignedTo !== authUser.person.id) {
        return NextResponse.json({ error: "You can only update your own tasks" }, { status: 403 });
      }

      const workDate = getWorkDate(authUser.organization.timezone);

      if (editId) {
        const existingUpdate = await repositories.taskUpdates.getById(editId);
        if (!existingUpdate || existingUpdate.taskId !== taskId) {
          return NextResponse.json({ error: "Update not found" }, { status: 404 });
        }
        if (existingUpdate.personId !== authUser.person.id && !can(authUser.person, "task:edit_any")) {
          return NextResponse.json({ error: "You can only edit your own updates" }, { status: 403 });
        }
        if (existingUpdate.workDate !== workDate && !can(authUser.person, "task:edit_any")) {
          return NextResponse.json({ error: "You can only edit today's update" }, { status: 400 });
        }

        const updated = await repositories.taskUpdates.edit(editId, {
          choice,
          note: note ?? null,
          waitingOnType: waitingOnType ?? null,
          waitingOnPersonId: waitingOnPersonId ?? null,
        });

        await repositories.events.create({
          orgId,
          projectId: task.projectId,
          taskId,
          actorId: authUser.person.id,
          eventType: "TASK_UPDATE_EDITED",
          payload: {
            updateId: editId,
            previousChoice: existingUpdate.choice,
            newChoice: choice,
            previousNote: existingUpdate.note,
            newNote: note ?? null,
          },
        });

        if (choice !== "blocked" && existingUpdate.choice === "blocked") {
          const state = await repositories.tasks.getState(taskId);
          if (state?.openBlockerId) {
            await repositories.blockers.resolve(state.openBlockerId);
            await repositories.tasks.updateState(taskId, { openBlockerId: null, status: "active" });
          }
        }
        if (choice === "blocked" && existingUpdate.choice !== "blocked") {
          const blocker = await repositories.blockers.create({
            orgId,
            projectId: task.projectId,
            taskId,
            openedBy: authUser.person.id,
            description: note ?? "No details provided",
            waitingOnPersonId: waitingOnPersonId ?? null,
          });
          await repositories.tasks.updateState(taskId, { status: "blocked", openBlockerId: blocker.id });
        }
        if (choice === "completed") {
          await repositories.tasks.updateState(taskId, { status: "completed" });
          await repositories.tasks.update(taskId, { completedAt: new Date() });
          const currentState = await repositories.tasks.getState(taskId);
          if (currentState?.openBlockerId) {
            await repositories.blockers.resolve(currentState.openBlockerId);
            await repositories.tasks.updateState(taskId, { openBlockerId: null });
          }
        }

        // Keep the task-level latest-note state in sync with today's edited update.
        const latestTodayUpdate = await repositories.taskUpdates.getByTaskAndDate(taskId, workDate);
        if (latestTodayUpdate) {
          await repositories.tasks.updateState(taskId, {
            lastUpdateAt: latestTodayUpdate.workDate,
            lastUpdateNote: latestTodayUpdate.note ?? null,
          });
        }

        return NextResponse.json({ success: true, update: updated });
      }

      const result = await applicationService.createTaskUpdate({
        orgId,
        taskId,
        personId: authUser.person.id,
        projectId: task.projectId,
        choice,
        note: note ?? null,
        workDate,
        timezone: authUser.organization.timezone,
        waitingOnType: waitingOnType ?? null,
        waitingOnPersonId: waitingOnPersonId ?? null,
      });

      if (!result.ok) {
        return NextResponse.json({ error: result.error }, { status: 409 });
      }

      return NextResponse.json({ success: true, update: result.value });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to save update" },
        { status: 500 },
      );
    }
  });
}
