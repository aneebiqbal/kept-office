import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { can } from "@/application/authorization";
import {
  GitHubConnectionService,
  createConnectionState,
  githubAppInstallUrl,
  verifyConnectionState,
} from "@/application/github/connection-service";
import { GitHubSyncService } from "@/application/github/sync-service";
import { ProjectKnowledgeService } from "@/application/knowledge/project-knowledge-service";
import { GitHubError } from "@/infrastructure/github/errors";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { projectId } = await params;
  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    const project = await container.repositories.projects.getById(projectId);
    if (!project || project.orgId !== orgId) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const service = new GitHubConnectionService(container.repositories);
    const [connection, installations, jobs] = await Promise.all([
      service.getConnection(projectId),
      container.repositories.github.listInstallations(orgId),
      container.repositories.github.listSyncJobs(projectId),
    ]);

    return NextResponse.json({ connection, installations, jobs });
  });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ projectId: string }> },
) {
  const cookieStore = await cookies();
  const authUser = await getAuthUserFromSession(cookieStore.get("kept_session")?.value);
  if (!authUser) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!can(authUser.person, "project:edit")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { projectId } = await params;
  const orgId = authUser.organization.id;
  const sessionCookie = cookieStore.get("kept_session")?.value ?? null;

  return withContainer(() => sessionCookie, orgId, async (container) => {
    const project = await container.repositories.projects.getById(projectId);
    if (!project || project.orgId !== orgId) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      installationId?: string;
      repositoryId?: string;
      repositoryOwner?: string;
      repositoryName?: string;
      defaultBranch?: string | null;
      state?: string;
    };

    const service = new GitHubConnectionService(container.repositories);

    if (body.action === "installed") {
      const state = verifyConnectionState(typeof body.state === "string" ? body.state : null);
      if (
        !state ||
        state.orgId !== orgId ||
        state.projectId !== projectId ||
        state.userId !== authUser.person.id
      ) {
        return NextResponse.json({ error: "Invalid GitHub connection state" }, { status: 400 });
      }
      const installationId = typeof body.installationId === "string" ? body.installationId : "";
      if (!installationId) {
        return NextResponse.json({ error: "installationId is required" }, { status: 400 });
      }
      const installations = await container.repositories.github.listInstallations(orgId);
      if (!installations.some((installation) => installation.installationId === installationId)) {
        return NextResponse.json(
          { error: "Installation not found for this organisation" },
          { status: 404 },
        );
      }
      try {
        const repositories = await service.listRepositories(installationId);
        return NextResponse.json({ installations, repositories, selectedInstallationId: installationId });
      } catch (error) {
        const message = error instanceof GitHubError ? error.message : "Unable to list repositories.";
        return NextResponse.json({ error: message }, { status: 502 });
      }
    }

    if (body.action === "disconnect") {
      await service.disconnect(projectId);
      return NextResponse.json({ ok: true });
    }

    if (body.action === "repositories") {
      if (!body.installationId) {
        return NextResponse.json({ error: "installationId is required" }, { status: 400 });
      }
      try {
        const repositories = await service.listRepositories(body.installationId);
        return NextResponse.json({ repositories });
      } catch (error) {
        const message = error instanceof GitHubError ? error.message : "Unable to list repositories.";
        return NextResponse.json({ error: message }, { status: 502 });
      }
    }

    if (body.action === "sync") {
      const connection = await service.getConnection(projectId);
      if (!connection || !connection.repositoryId || !connection.installationId) {
        return NextResponse.json({ error: "Project is not connected to a repository" }, { status: 400 });
      }

      // Manual and scheduled processing share the same atomic claim, so a job
      // can never be ingested twice at the same time.
      const workerId = `manual-${projectId}-${process.pid}-${Date.now()}`;
      let claimed = await container.repositories.github.claimProjectSyncJob(projectId, workerId);

      if (!claimed) {
        const jobs = await container.repositories.github.listSyncJobs(projectId);
        if (jobs.some((row) => row.status === "running")) {
          return NextResponse.json({ ok: true, alreadyRunning: true });
        }
        const targetSha = connection.lastDetectedSha ?? connection.lastSyncedSha;
        await container.repositories.github.createSyncJob({
          orgId,
          projectId,
          installationId: connection.installationId,
          repositoryId: connection.repositoryId,
          repositoryOwner: connection.repositoryOwner ?? "",
          repositoryName: connection.repositoryName ?? "",
          branch: connection.defaultBranch,
          beforeSha: targetSha ? connection.lastSyncedSha : null,
          afterSha: targetSha ?? "HEAD",
          forced: false,
        });
        claimed = await container.repositories.github.claimProjectSyncJob(projectId, workerId);
      }

      if (!claimed) {
        return NextResponse.json({ ok: true, alreadyRunning: true });
      }
      const job = claimed;

      try {
        const knowledge = new ProjectKnowledgeService(container.repositories, container.aiExecutor);
        const sync = new GitHubSyncService(container.repositories, knowledge);
        await sync.processJob(job.id);
      } catch (error) {
        console.error("Manual GitHub sync failed", error);
        return NextResponse.json(
          { error: "GitHub synchronisation could not be started." },
          { status: 500 },
        );
      }

      // Return the refreshed state so the UI can show success/empty/failed.
      const [freshConnection, freshJobs] = await Promise.all([
        service.getConnection(projectId),
        container.repositories.github.listSyncJobs(projectId),
      ]);
      const freshJob = freshJobs.find((row) => row.id === job.id) ?? job;
      return NextResponse.json({ ok: true, connection: freshConnection, job: freshJob });
    }

    if (body.action === "prepare") {
      const state = createConnectionState(orgId, projectId, authUser.person.id);
      return NextResponse.json({ state, installUrl: githubAppInstallUrl(state) });
    }

    if (body.action === "connect") {
      if (!body.installationId || !body.repositoryId || !body.repositoryOwner || !body.repositoryName) {
        return NextResponse.json(
          { error: "installationId, repositoryId, repositoryOwner and repositoryName are required" },
          { status: 400 },
        );
      }

      let connection: Awaited<ReturnType<typeof service.connect>>;
      try {
        connection = await service.connect({
          orgId,
          projectId,
          installationId: body.installationId,
          repositoryId: body.repositoryId,
          repositoryOwner: body.repositoryOwner,
          repositoryName: body.repositoryName,
          defaultBranch: body.defaultBranch ?? null,
          userId: authUser.person.id,
        });
      } catch (error) {
        // Return JSON so the browser can surface a real message instead of a
        // generic "could not connect" toast caused by an HTML error page.
        console.error("GitHub repository connection failed", error);
        return NextResponse.json(
          { error: "Could not save the GitHub repository connection." },
          { status: 500 },
        );
      }

      // Initial ingestion runs as a background job, never in the request. A
      // job-queue failure must not make a successful association look failed.
      let jobQueued = true;
      try {
        await container.repositories.github.createSyncJob({
          orgId,
          projectId,
          installationId: connection.installationId ?? body.installationId,
          repositoryId: connection.repositoryId ?? body.repositoryId,
          repositoryOwner: body.repositoryOwner,
          repositoryName: body.repositoryName,
          branch: connection.defaultBranch,
          beforeSha: null,
          afterSha: "HEAD",
          forced: false,
        });
      } catch (error) {
        jobQueued = false;
        console.error("GitHub initial sync job could not be queued", error);
      }

      return NextResponse.json({ ok: true, connection, jobQueued });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  });
}
