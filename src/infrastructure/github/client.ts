import { GitHubError, mapStatusToKind, rateLimitResetMs, retryAfterFrom } from "./errors";

export interface GitHubRepository {
  id: number;
  name: string;
  fullName: string;
  ownerLogin: string;
  ownerType: string | null;
  defaultBranch: string;
  private: boolean;
  htmlUrl: string;
}

export interface GitHubTreeEntry {
  path: string;
  type: "blob" | "tree" | string;
  sha: string;
  size: number | null;
}

export interface GitHubCommit {
  sha: string;
  message: string;
  authorName: string | null;
  authorLogin: string | null;
  url: string | null;
}

export interface GitHubChangedFile {
  filename: string;
  status: "added" | "modified" | "removed" | "renamed" | "changed" | "copied" | "unchanged" | string;
  additions: number;
  deletions: number;
  changes: number;
  previousFilename: string | null;
  patch: string | null;
  rawUrl: string | null;
  contentsUrl: string | null;
}

export interface GitHubCompare {
  status: string;
  aheadBy: number;
  behindBy: number;
  totalCommits: number;
  commits: GitHubCommit[];
  files: GitHubChangedFile[];
}

export interface GitHubFileContent {
  path: string;
  sha: string;
  size: number;
  content: string;
  encoding: string;
}

const API_BASE = "https://api.github.com";

interface RequestOptions {
  installationId: string | number;
  /** Override the token (used in tests / when a token is already known). */
  token?: string;
}

/**
 * Minimal GitHub REST client for the Kept Dev Integration GitHub App.
 *
 * It performs read-only operations only. Installation tokens are obtained from
 * the caller-supplied cache and never stored. `fetchImpl` is injectable so the
 * client can be unit-tested without network access.
 */
export class GitHubAppClient {
  constructor(
    private readonly getToken: (installationId: string | number) => Promise<string>,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async listRepositories(
    options: RequestOptions,
    perPage = 100,
  ): Promise<GitHubRepository[]> {
    const data = await this.request<{ repositories?: GitHubApiRepository[] }>(
      "/installation/repositories",
      { ...options, query: `per_page=${perPage}` },
    );
    return (data?.repositories ?? []).map(mapRepository);
  }

  async getRepository(
    owner: string,
    repo: string,
    options: RequestOptions,
  ): Promise<GitHubRepository> {
    const data = await this.request<GitHubApiRepository>(
      `/repos/${owner}/${repo}`,
      options,
    );
    return mapRepository(data);
  }

  async getDefaultBranch(
    owner: string,
    repo: string,
    options: RequestOptions,
  ): Promise<string> {
    const repository = await this.getRepository(owner, repo, options);
    return repository.defaultBranch;
  }

  /** Resolve a branch/tag/sha to its current commit sha. */
  async getBranchCommit(
    owner: string,
    repo: string,
    ref: string,
    options: RequestOptions,
  ): Promise<string> {
    const data = await this.request<{ sha?: string }>(
      `/repos/${owner}/${repo}/commits/${encodeURIComponent(ref)}`,
      options,
    );
    return String(data?.sha ?? "");
  }

  async getTree(
    owner: string,
    repo: string,
    ref: string,
    options: RequestOptions,
  ): Promise<GitHubTreeEntry[]> {
    const data = await this.request<{
      tree?: Array<{
        path?: string;
        type?: string;
        sha?: string;
        size?: number;
      }>;
      truncated?: boolean;
    }>(`/repos/${owner}/${repo}/git/trees/${encodeURIComponent(ref)}`, {
      ...options,
      query: "recursive=1",
    });
    return (data?.tree ?? []).map((entry) => ({
      path: String(entry.path ?? ""),
      type: String(entry.type ?? ""),
      sha: String(entry.sha ?? ""),
      size: typeof entry.size === "number" ? entry.size : null,
    }));
  }

  async getFileContent(
    owner: string,
    repo: string,
    path: string,
    ref: string,
    options: RequestOptions,
  ): Promise<GitHubFileContent | null> {
    const data = await this.request<{
      path?: string;
      sha?: string;
      size?: number;
      content?: string;
      encoding?: string;
    }>(`/repos/${owner}/${repo}/contents/${path.split("/").map(encodeURIComponent).join("/")}`, {
      ...options,
      query: `ref=${encodeURIComponent(ref)}`,
      allowNotFound: true,
    });
    if (!data || !data.content || data.encoding !== "base64") return null;
    return {
      path: String(data.path ?? path),
      sha: String(data.sha ?? ""),
      size: Number(data.size ?? 0),
      content: Buffer.from(data.content, "base64").toString("utf8"),
      encoding: String(data.encoding ?? "base64"),
    };
  }

  async compare(
    owner: string,
    repo: string,
    base: string,
    head: string,
    options: RequestOptions,
  ): Promise<GitHubCompare> {
    const data = await this.request<{
      status?: string;
      ahead_by?: number;
      behind_by?: number;
      total_commits?: number;
      commits?: Array<{
        sha?: string;
        commit?: { message?: string; author?: { name?: string } | null };
        author?: { login?: string } | null;
        html_url?: string;
      }>;
      files?: Array<{
        filename?: string;
        status?: string;
        additions?: number;
        deletions?: number;
        changes?: number;
        previous_filename?: string;
        patch?: string;
        raw_url?: string;
        contents_url?: string;
      }>;
    }>(
      `/repos/${owner}/${repo}/compare/${encodeURIComponent(base)}...${encodeURIComponent(head)}`,
      options,
    );

    return {
      status: String(data?.status ?? "unknown"),
      aheadBy: Number(data?.ahead_by ?? 0),
      behindBy: Number(data?.behind_by ?? 0),
      totalCommits: Number(data?.total_commits ?? 0),
      commits: (data?.commits ?? []).map((commit) => ({
        sha: String(commit.sha ?? ""),
        message: String(commit.commit?.message ?? ""),
        authorName: commit.commit?.author?.name ?? null,
        authorLogin: commit.author?.login ?? null,
        url: commit.html_url ?? null,
      })),
      files: (data?.files ?? []).map((file) => ({
        filename: String(file.filename ?? ""),
        status: String(file.status ?? "changed"),
        additions: Number(file.additions ?? 0),
        deletions: Number(file.deletions ?? 0),
        changes: Number(file.changes ?? 0),
        previousFilename: file.previous_filename ?? null,
        patch: file.patch ?? null,
        rawUrl: file.raw_url ?? null,
        contentsUrl: file.contents_url ?? null,
      })),
    };
  }

  private async request<T>(
    path: string,
    options: RequestOptions & {
      query?: string;
      allowNotFound?: boolean;
    },
  ): Promise<T> {
    const token = options.token ?? (await this.getToken(options.installationId));
    const url = `${API_BASE}${path}${options.query ? `?${options.query}` : ""}`;

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${token}`,
          "X-GitHub-Api-Version": "2022-11-28",
        },
      });
    } catch (error) {
      throw new GitHubError(
        "network",
        `GitHub request failed: ${error instanceof Error ? error.message : "network error"}`,
      );
    }

    if (!response.ok) {
      if (options.allowNotFound && response.status === 404) {
        return null as T;
      }
      const kind = mapStatusToKind(response.status);
      const retryAfterMs =
        kind === "rate_limited" ? rateLimitResetMs(response) ?? retryAfterFrom(response) : retryAfterFrom(response);
      throw new GitHubError(
        kind,
        `GitHub request failed (${response.status}) for ${path.split("?")[0]}.`,
        { status: response.status, retryAfterMs },
      );
    }

    if (response.status === 204) return null as T;
    try {
      return (await response.json()) as T;
    } catch {
      throw new GitHubError("invalid_response", "GitHub returned an invalid JSON response.");
    }
  }
}

interface GitHubApiRepository {
  id: number;
  name: string;
  full_name: string;
  default_branch?: string;
  private?: boolean;
  html_url?: string;
  owner?: { login?: string; type?: string };
}

function mapRepository(data: GitHubApiRepository): GitHubRepository {
  return {
    id: Number(data.id),
    name: String(data.name ?? ""),
    fullName: String(data.full_name ?? ""),
    ownerLogin: String(data.owner?.login ?? ""),
    ownerType: data.owner?.type ?? null,
    defaultBranch: String(data.default_branch ?? "main"),
    private: Boolean(data.private),
    htmlUrl: String(data.html_url ?? ""),
  };
}
