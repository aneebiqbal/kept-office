type FileType = "markdown" | "text" | "json" | "yaml" | "code" | "image" | "other";

const EXTENSION_MAP: Record<string, FileType> = {
  ".md": "markdown",
  ".markdown": "markdown",
  ".txt": "text",
  ".text": "text",
  ".json": "json",
  ".yaml": "yaml",
  ".yml": "yaml",
  ".ts": "code",
  ".tsx": "code",
  ".js": "code",
  ".jsx": "code",
  ".py": "code",
  ".go": "code",
  ".rs": "code",
  ".java": "code",
  ".rb": "code",
  ".css": "code",
  ".html": "code",
  ".svg": "image",
  ".png": "image",
  ".jpg": "image",
  ".jpeg": "image",
  ".gif": "image",
  ".webp": "image",
};

export function classifyFile(filePath: string): FileType {
  const ext = filePath.substring(filePath.lastIndexOf(".")).toLowerCase();
  return EXTENSION_MAP[ext] ?? "other";
}

export function isTextFile(filePath: string): boolean {
  const type = classifyFile(filePath);
  return ["markdown", "text", "json", "yaml", "code"].includes(type);
}
