"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";
import { Github, RefreshCw, Unlink } from "lucide-react";

interface GitHubConnection {
  projectId: string;
  installationId: string | null;
  repositoryId: string | null;
  repositoryOwner: string | null;
  repositoryName: string | null;
  defaultBranch: string | null;
  detectionEnabled: boolean;
  lastDetectedSha: string | null;
  lastSyncedSha: string | null;
  lastSyncStatus: string | null;
  lastSyncError: string | null;
}

interface GitHubInstallation {
  id: string;
  installationId: string;
  accountLogin: string;
  accountType: string | null;
  status: string;
}

interface GitHubRepository {
  id: number;
  name: string;
  fullName: string;
  ownerLogin: string;
  defaultBranch: string;
}

interface GitHubSyncJob {
  id: string;
  status: string;
  afterSha: string;
  attempts: number;
  lastError: string | null;
  createdAt: string;
}

interface KnowledgeProposal {
  id: string;
  changeType: "add" | "update" | "archive";
  kind: "fact" | "knowledge";
  targetFactId: string | null;
  targetKnowledgeId: string | null;
  proposedFact: string | null;
  proposedTopic: string | null;
  proposedContent: string | null;
  rationale: string | null;
  confidence: number;
  status: string;
}

interface ResponseShape {
  connection: GitHubConnection | null;
  installations: GitHubInstallation[];
  jobs: GitHubSyncJob[];
}

/** Parse a JSON body without throwing on HTML/non-JSON error responses. */
async function readJsonBody(res: Response): Promise<Record<string, unknown>> {
  const text = await res.text().catch(() => "");
  if (!text) return {};
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function GitHubConnectionCard({ projectId }: { projectId: string }) {
  const router = useRouter();
  const { show } = useToast();
  const [data, setData] = useState<ResponseShape | null>(null);
  const [repositories, setRepositories] = useState<GitHubRepository[]>([]);
  const [selectedInstallation, setSelectedInstallation] = useState<string>("");
  const [selectedRepository, setSelectedRepository] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [proposals, setProposals] = useState<KnowledgeProposal[]>([]);
  const [installedLoading, setInstalledLoading] = useState(false);
  const [installedEmpty, setInstalledEmpty] = useState(false);
  const [banner, setBanner] = useState<{ tone: "success" | "danger"; message: string } | null>(null);

  const load = useCallback(async () => {
    const [connectionRes, proposalsRes] = await Promise.all([
      fetch(`/api/projects/${projectId}/github`),
      fetch(`/api/projects/${projectId}/github/proposals`),
    ]);
    if (connectionRes.ok) setData((await connectionRes.json()) as ResponseShape);
    if (proposalsRes.ok) {
      const body = (await proposalsRes.json()) as { proposals: KnowledgeProposal[] };
      setProposals(body.proposals);
    }
  }, [projectId]);

  useEffect(() => {
    load().catch(() => undefined);

    const params = new URLSearchParams(window.location.search);
    const github = params.get("github");
    const installationId = params.get("installation_id");
    const state = params.get("state");
    const error = params.get("error");
    const cleanup = () => {
      if (window.location.search) window.history.replaceState({}, "", window.location.pathname);
    };

    if (error) {
      setBanner({
        tone: "danger",
        message: error === "github_installation_missing"
          ? "GitHub installation did not complete. Try connecting again."
          : "GitHub connection failed.",
      });
      cleanup();
      return;
    }
    if (github === "installation_removed") {
      setBanner({ tone: "success", message: "GitHub installation removed." });
      cleanup();
      return;
    }

    if (github === "connected" && installationId && state) {
      let cancelled = false;
      setInstalledLoading(true);
      fetch(`/api/projects/${projectId}/github`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "installed", installationId, state }),
      })
        .then(async (res) => {
          const body = (await res.json().catch(() => ({}))) as {
            installations?: GitHubInstallation[];
            repositories?: GitHubRepository[];
            selectedInstallationId?: string;
            error?: string;
          };
          if (cancelled) return;
          if (!res.ok) {
            setInstalledEmpty(false);
            setBanner({
              tone: "danger",
              message: body.error ?? "Could not load GitHub repositories.",
            });
            return;
          }
          setData((prev) => ({
            connection: prev?.connection ?? null,
            installations: body.installations ?? prev?.installations ?? [],
            jobs: prev?.jobs ?? [],
          }));
          const loadedRepositories = body.repositories ?? [];
          setRepositories(loadedRepositories);
          setSelectedInstallation(body.selectedInstallationId ?? installationId);
          setInstalledEmpty(loadedRepositories.length === 0);
          setBanner({
            tone: "success",
            message: loadedRepositories.length > 0
              ? "GitHub App connected. Select a repository to link it to this project."
              : "GitHub App connected. No repositories are accessible yet.",
          });
        })
        .catch(() => {
          if (!cancelled) {
            setBanner({ tone: "danger", message: "Could not load GitHub repositories." });
          }
        })
        .finally(() => {
          if (!cancelled) setInstalledLoading(false);
        });
      return () => {
        cancelled = true;
        cleanup();
      };
    }

    cleanup();
  }, [projectId, load]);

  function installationLabel(installation: GitHubInstallation) {
    return `${installation.accountLogin} (${installation.accountType ?? "account"})`;
  }

  async function prepareInstall() {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/github`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "prepare" }),
      });
      const body = (await res.json()) as { installUrl?: string; error?: string };
      if (!res.ok || !body.installUrl) {
        show(body.error ?? "Could not start the GitHub connection.", "danger");
        return;
      }
      window.location.href = body.installUrl;
    } catch {
      show("Could not start the GitHub connection.", "danger");
    } finally {
      setBusy(false);
    }
  }

  async function loadRepositories(installationId: string) {
    setSelectedInstallation(installationId);
    setRepositories([]);
    setInstalledEmpty(false);
    if (!installationId) return;
    const res = await fetch(`/api/projects/${projectId}/github`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "repositories", installationId }),
    });
    const body = (await res.json().catch(() => ({}))) as { repositories?: GitHubRepository[]; error?: string };
    if (!res.ok) {
      show(body.error ?? "Could not load repositories.", "danger");
      return;
    }
    setRepositories(body.repositories ?? []);
  }

  async function connect() {
    const repository = repositories.find((row) => String(row.id) === selectedRepository);
    if (!repository || !selectedInstallation) {
      show("Select an installation and a repository.", "danger");
      return;
    }
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/github`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "connect",
          installationId: selectedInstallation,
          repositoryId: String(repository.id),
          repositoryOwner: repository.ownerLogin,
          repositoryName: repository.name,
          defaultBranch: repository.defaultBranch,
        }),
      });
      const body = await readJsonBody(res);
      if (!res.ok) {
        const message = typeof body.error === "string" && body.error
          ? body.error
          : `Could not connect the repository (${res.status}).`;
        show(message, "danger");
        return;
      }
      show(
        body.jobQueued === false
          ? "Repository connected. Initial sync could not be queued."
          : "Repository connected. Initial sync queued.",
        body.jobQueued === false ? "danger" : "success",
      );
      await load();
      router.refresh();
    } catch {
      show("Could not connect the repository.", "danger");
    } finally {
      setBusy(false);
    }
  }

  async function sync() {
    setBusy(true);
    setBanner(null);
    try {
      const res = await fetch(`/api/projects/${projectId}/github`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync" }),
      });
      const body = await readJsonBody(res);
      if (!res.ok) {
        const message = typeof body.error === "string" && body.error
          ? body.error
          : `Could not synchronise (${res.status}).`;
        show(message, "danger");
        return;
      }
      const connection = body.connection as GitHubConnection | null | undefined;
      if (connection?.lastSyncStatus === "failed") {
        show(connection.lastSyncError ?? "Synchronisation failed.", "danger");
      } else if (connection?.lastSyncStatus === "empty") {
        show(connection.lastSyncError ?? "Nothing to synchronise.", "info");
      } else {
        show("Synchronisation completed.", "success");
      }
      await load();
      router.refresh();
    } catch {
      show("Could not synchronise.", "danger");
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/github`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "disconnect" }),
      });
      if (!res.ok) {
        show("Could not disconnect.", "danger");
        return;
      }
      show("Repository disconnected. Existing knowledge was preserved.", "success");
      await load();
      router.refresh();
    } catch {
      show("Could not disconnect.", "danger");
    } finally {
      setBusy(false);
    }
  }

  async function reviewProposal(proposalId: string, action: "approve" | "reject") {
    setBusy(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/github/proposals/${proposalId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        show("Could not review the proposal.", "danger");
        return;
      }
      show(action === "approve" ? "Proposal applied." : "Proposal rejected.", "success");
      await load();
      router.refresh();
    } catch {
      show("Could not review the proposal.", "danger");
    } finally {
      setBusy(false);
    }
  }

  const connection = data?.connection ?? null;

  return (
    <Card className="mb-8">
      <CardHeader>
        <div className="flex items-center gap-2">
          <Github className="h-3.5 w-3.5 text-text-muted" />
          GitHub repository
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {banner && <Alert tone={banner.tone} title={banner.message} />}

        {installedLoading && (
          <p className="text-xs text-text-muted">Loading GitHub repositories…</p>
        )}

        {!installedLoading && installedEmpty && (
          <p className="text-xs text-text-muted">
            This installation has no repositories accessible yet. Select another installation, or grant access in GitHub.
          </p>
        )}

        {connection?.repositoryName ? (
          <div className="space-y-3">
            <div>
              <p className="text-sm font-medium text-text">
                {connection.repositoryOwner}/{connection.repositoryName}
              </p>
              <p className="text-xs text-text-muted">
                {connection.defaultBranch ? `Default branch: ${connection.defaultBranch} · ` : ""}
                {connection.lastSyncStatus === "success"
                  ? `Last synced ${connection.lastSyncedSha?.slice(0, 8) ?? ""}`
                  : connection.lastSyncStatus === "empty"
                    ? "Nothing to sync — repository is empty or has no eligible files"
                    : connection.lastSyncStatus
                      ? `Last sync ${connection.lastSyncStatus}`
                      : "Never synchronised"}
              </p>
              {connection.lastSyncError && connection.lastSyncStatus !== "empty" && (
                <p className="mt-1 text-xs text-danger">{connection.lastSyncError}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" icon={<RefreshCw className="h-3.5 w-3.5" />} onClick={sync} loading={busy}>
                Sync now
              </Button>
              <Button size="sm" variant="ghost" icon={<Unlink className="h-3.5 w-3.5" />} onClick={disconnect} loading={busy}>
                Disconnect
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm text-text-muted">
              Connect a GitHub account or organisation and select a repository. Kept analyses changes and helps keep project knowledge current.
            </p>
            <Button size="sm" icon={<Github className="h-3.5 w-3.5" />} onClick={prepareInstall} loading={busy}>
              Connect GitHub
            </Button>
          </div>
        )}

        {data && data.installations.length > 0 && !connection?.repositoryName && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-text-secondary">
              Installation
              <select
                className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                value={selectedInstallation}
                onChange={(event) => loadRepositories(event.target.value)}
              >
                <option value="">Select an installation</option>
                {data.installations.map((installation) => (
                  <option key={installation.id} value={installation.installationId}>
                    {installationLabel(installation)}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium text-text-secondary">
              Repository
              <select
                className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text"
                value={selectedRepository}
                onChange={(event) => setSelectedRepository(event.target.value)}
                disabled={repositories.length === 0}
              >
                <option value="">{repositories.length === 0 ? "Select an installation first" : "Select a repository"}</option>
                {repositories.map((repository) => (
                  <option key={repository.id} value={String(repository.id)}>
                    {repository.fullName}
                  </option>
                ))}
              </select>
            </label>
            <div className="sm:col-span-2">
              <Button size="sm" onClick={connect} loading={busy} disabled={!selectedRepository}>
                Connect repository
              </Button>
            </div>
          </div>
        )}

        {proposals.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-text-faint">
              Knowledge review ({proposals.length})
            </p>
            <div className="space-y-2">
              {proposals.map((proposal) => (
                <div key={proposal.id} className="rounded-lg border border-border-subtle p-2.5">
                  <p className="text-xs font-medium text-text-muted">
                    {proposal.changeType.toUpperCase()} · {proposal.kind}
                    {proposal.proposedFact ? ` · ${proposal.proposedFact}` : ""}
                    {proposal.proposedContent ? ` · ${proposal.proposedContent.slice(0, 80)}` : ""}
                  </p>
                  {proposal.rationale && (
                    <p className="mt-1 text-xs text-text-faint">{proposal.rationale}</p>
                  )}
                  <div className="mt-2 flex gap-2">
                    <Button size="sm" variant="secondary" loading={busy} onClick={() => reviewProposal(proposal.id, "approve")}>
                      Approve
                    </Button>
                    <Button size="sm" variant="ghost" loading={busy} onClick={() => reviewProposal(proposal.id, "reject")}>
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {data && data.jobs.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-text-faint">Recent syncs</p>
            <div className="space-y-1">
              {data.jobs.slice(0, 5).map((job) => (
                <div key={job.id} className="flex items-center justify-between text-xs text-text-muted">
                  <span className="font-mono">{job.afterSha.slice(0, 8)}</span>
                  <span>{job.status}{job.attempts > 0 ? ` · ${job.attempts} attempt(s)` : ""}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
