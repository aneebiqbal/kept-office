/**
 * Shared file-filtering rules for ingestion (ZIP and GitHub).
 *
 * These rules are deliberately explicit: a file is skipped only when it is
 * generated, a dependency, a lockfile, a binary, or simply too large to be
 * useful project knowledge.
 */

export const IGNORED_DIRECTORIES = new Set([
  ".git",
  "node_modules",
  "dist",
  "build",
  ".next",
  ".turbo",
  ".cache",
  "coverage",
  ".venv",
  "venv",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache",
  ".gradle",
  ".idea",
  ".vscode",
  "vendor",
  "target",
  "out",
  "bin",
  "obj",
  ".terraform",
  ".serverless",
  ".parcel-cache",
]);

export const IGNORED_FILE_NAMES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lockb",
  "composer.lock",
  "poetry.lock",
  "gemfile.lock",
  "cargo.lock",
  "go.sum",
  "deps.edn",
  ".ds_store",
  "thumbs.db",
]);

/**
 * Low-value dotfiles that describe repository hygiene rather than the project
 * itself. They are never useful as standalone knowledge (a `.gitignore` entry
 * list or a real `.env` file) and `.env*` files can contain live secrets.
 */
export const LOW_VALUE_FILE_NAMES = new Set([
  ".gitignore",
  ".gitattributes",
  ".gitmodules",
  ".env",
  ".npmrc",
  ".yarnrc",
  ".editorconfig",
]);

export const IGNORED_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".svg",
  ".pdf", ".zip", ".tar", ".gz", ".tgz", ".rar", ".7z",
  ".woff", ".woff2", ".ttf", ".otf", ".eot",
  ".mp4", ".mov", ".avi", ".mkv", ".webm",
  ".mp3", ".wav", ".ogg", ".flac",
  ".exe", ".dll", ".so", ".dylib", ".class", ".jar",
  ".map", ".min.js", ".min.css", ".lock",
]);

export const DEFAULT_MAX_FILE_SIZE = 200 * 1024;
export const DEFAULT_MAX_FILES = 500;
export const DEFAULT_MAX_TOTAL_SIZE = 4 * 1024 * 1024;

export interface IgnoreOptions {
  maxFileSize?: number;
  maxFiles?: number;
  maxTotalSize?: number;
}

export function shouldIgnorePath(path: string, _options: IgnoreOptions = {}): boolean {
  const normalized = path.replace(/\\/g, "/");
  const segments = normalized.split("/").filter(Boolean);
  const fileName = segments[segments.length - 1] ?? "";
  const extension = `.${fileName.split(".").pop()?.toLowerCase() ?? ""}`;

  for (const segment of segments) {
    if (IGNORED_DIRECTORIES.has(segment.toLowerCase())) return true;
  }
  const lowerName = fileName.toLowerCase();
  if (IGNORED_FILE_NAMES.has(lowerName)) return true;
  if (LOW_VALUE_FILE_NAMES.has(lowerName)) return true;
  // `.env`, `.env.local`, `.env.production`, ... — never ingest environment files.
  if (/^\.env(\.|$)/.test(lowerName)) return true;
  if (IGNORED_EXTENSIONS.has(extension)) return true;

  return false;
}

export function isTooLarge(size: number, options: IgnoreOptions = {}): boolean {
  return size > (options.maxFileSize ?? DEFAULT_MAX_FILE_SIZE);
}

export function filterIngestFiles<T extends { path: string; text: string }>(
  files: T[],
  options: IgnoreOptions = {},
): { kept: T[]; ignored: string[] } {
  const maxFiles = options.maxFiles ?? DEFAULT_MAX_FILES;
  const maxTotalSize = options.maxTotalSize ?? DEFAULT_MAX_TOTAL_SIZE;
  const kept: T[] = [];
  const ignored: string[] = [];
  let total = 0;

  for (const file of files) {
    const size = Buffer.byteLength(file.text, "utf8");
    if (shouldIgnorePath(file.path, options) || isTooLarge(size, options)) {
      ignored.push(file.path);
      continue;
    }
    if (kept.length >= maxFiles || total + size > maxTotalSize) {
      ignored.push(file.path);
      continue;
    }
    kept.push(file);
    total += size;
  }

  return { kept, ignored };
}
