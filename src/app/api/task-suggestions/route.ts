import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { canSeeProject, seesAllOrgProjects } from "@/application/project-visibility";
import { can } from "@/application/authorization";
import { classifyMessageLocal } from "@/application/message-classifier";
import { retrieveNarrowContext } from "@/application/narrow-context";
import { aiFailureResponse } from "@/lib/ai/ai-errors";
import type { SuggestTasksInput } from "@/infrastructure/ai/contracts/ai";

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);

  if (!authUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!can(authUser.person, "ai:use")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    try {
      const body = await request.json();
      const { projectId, clientMessage, source } = body;

      if (!projectId) {
        return NextResponse.json({ error: "projectId is required" }, { status: 400 });
      }
      if (source === "client_message" && !clientMessage?.trim()) {
        return NextResponse.json({ error: "clientMessage is required" }, { status: 400 });
      }

      const { repositories, aiService } = container;

      const project = await repositories.projects.getById(projectId);
      if (!project || project.orgId !== orgId) {
        return NextResponse.json({ error: "Project not found or you don't have access" }, { status: 404 });
      }

      const canManage = seesAllOrgProjects(authUser.person);
      if (!canManage) {
        const hasAccess = await canSeeProject(repositories, {
          id: authUser.person.id,
          role: authUser.person.role,
          orgId,
        }, project);
        if (!hasAccess) {
          return NextResponse.json({ error: "Project not found or you don't have access" }, { status: 404 });
        }
      }

      // Step 1: Classify message to determine if tasks should even be suggested
      const messageType = source === "client_message"
        ? classifyMessageLocal(clientMessage)
        : { messageType: "OTHER", requiresTaskSuggestion: true };

      const shouldSuggestTasks = source === "weekly_plan" ||
        (messageType.requiresTaskSuggestion && clientMessage.trim().length > 10);

      if (!shouldSuggestTasks) {
        return NextResponse.json({
          suggestions: [],
          messageType: messageType.messageType,
          reason: "Message type does not warrant task suggestions",
        });
      }

      // Step 2: Retrieve narrow context
      const context = source === "client_message"
        ? await retrieveNarrowContext(repositories, projectId, clientMessage)
        : null;

      const projectTasks = await repositories.tasks.getByProjectId(projectId);
      const activeTasks: SuggestTasksInput["activeTasks"] = [];
      for (const task of projectTasks) {
        const state = await repositories.tasks.getState(task.id);
        const status = state?.status ?? "active";
        if (status !== "cancelled" && status !== "completed") {
          const assignee = await repositories.people.getById(task.assignedTo);
          activeTasks.push({
            id: task.id,
            title: task.title,
            status,
            assigneeName: assignee?.name,
          });
        }
      }

      const knowledge = (context?.knowledge ?? [])
        .slice(0, 6)
        .map((k) => ({ topic: k, content: k }));

      const recentClientMessages = source === "client_message"
        ? (context?.recentMessages ?? []).filter((m) => m.startsWith("Client:")).slice(0, 5).map((m) => m.replace("Client: ", ""))
        : (await repositories.messages.getByProjectId(projectId))
            .filter((m) => m.direction === "inbound")
            .slice(0, 5)
            .map((m) => m.text);

      const input: SuggestTasksInput = {
        projectId,
        projectName: project.name,
        source: source === "weekly_plan" ? "weekly_plan" : "client_message",
        clientMessage: clientMessage ?? undefined,
        activeTasks,
        knowledge,
        recentClientMessages,
      };

      // Step 3: Match existing tasks first (deterministic, no LLM)
      const matchedTasks = matchExistingTasks(clientMessage, activeTasks);

      // Step 4: Only call AI if no strong existing match and message warrants it
      if (matchedTasks.length > 0) {
        return NextResponse.json({
          suggestions: matchedTasks.map((t) => ({
            title: t.title,
            reason: "Related to existing active work",
            relatedTaskId: t.id,
            relatedTaskTitle: t.title,
          })),
          messageType: messageType.messageType,
          source: "existing_task_match",
        });
      }

      // Step 5: AI suggestions with strict limits. A real provider failure is
      // surfaced to the caller; it is never silently masked by the mock.
      let result;
      try {
        result = await aiService.suggestTasks(input);
      } catch (error) {
        return aiFailureResponse(error, { suggestions: [] });
      }

      // Step 6: Filter and limit suggestions
      const filtered = result.suggestions
        .filter((s) => isDirectlyCausedByMessage(s.title, clientMessage))
        .filter((s) => !isDuplicateOfExisting(s.title, activeTasks))
        .slice(0, 2);

      return NextResponse.json({
        suggestions: filtered,
        messageType: messageType.messageType,
        source: "ai_suggestion",
      });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Failed to generate suggestions" },
        { status: 500 },
      );
    }
  });
}

function matchExistingTasks(
  message: string,
  activeTasks: Array<{ id: string; title: string; status: string }>,
): Array<{ id: string; title: string }> {
  if (!message) return [];
  const messageWords = message.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
  const matched: Array<{ id: string; title: string }> = [];

  for (const task of activeTasks) {
    const taskWords = task.title.toLowerCase().split(/\s+/).filter((w) => w.length > 3);
    const overlap = messageWords.filter((w) => taskWords.some((tw) => tw.includes(w) || w.includes(tw))).length;
    if (overlap >= 2 || (overlap >= 1 && messageWords.length <= 5)) {
      matched.push({ id: task.id, title: task.title });
    }
  }

  return matched.slice(0, 3);
}

function isDirectlyCausedByMessage(suggestionTitle: string, message: string): boolean {
  if (!message) return false;
  const suggestionWords = suggestionTitle.toLowerCase().split(/\s+/).filter((w) => w.length > 4);
  const messageLower = message.toLowerCase();

  const verbs = ["fix", "add", "build", "implement", "create", "verify", "check", "review", "update", "complete", "deploy", "test", "validate", "configure", "setup", "resolve", "investigate"];
  const hasActionVerb = suggestionWords.some((w) => verbs.some((v) => w.startsWith(v)));
  if (!hasActionVerb) return false;

  const meaningfulWords = suggestionWords.filter((w) => !["complete", "verify", "task", "project", "feature"].includes(w));
  const matchCount = meaningfulWords.filter((w) => messageLower.includes(w)).length;
  return matchCount >= 1;
}

function isDuplicateOfExisting(
  suggestionTitle: string,
  activeTasks: Array<{ id: string; title: string; status: string }>,
): boolean {
  const suggestionLower = suggestionTitle.toLowerCase();
  return activeTasks.some((task) => {
    const taskLower = task.title.toLowerCase();
    const suggestionWords = suggestionLower.split(/\s+/).filter((w) => w.length > 3);
    const taskWords = taskLower.split(/\s+/).filter((w) => w.length > 3);
    const overlap = suggestionWords.filter((w) => taskWords.some((tw) => tw.includes(w) || w.includes(tw))).length;
    return overlap >= Math.min(suggestionWords.length, taskWords.length) * 0.6;
  });
}
