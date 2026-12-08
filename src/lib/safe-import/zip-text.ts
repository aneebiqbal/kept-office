import { inflateRawSync } from "node:zlib";

const LOCAL_FILE_HEADER = 0x04034b50;
const CENTRAL_DIRECTORY = 0x02014b50;
const EOCD = 0x06054b50;

const TEXT_EXTENSIONS = new Set([
  ".md", ".txt", ".markdown", ".json", ".yaml", ".yml", ".log",
  ".ts", ".tsx", ".js", ".jsx", ".py", ".rb", ".go", ".rs",
  ".html", ".htm", ".css", ".csv", ".xml", ".rtf",
]);

const DOCUMENT_EXTENSIONS = new Set([".docx", ".doc", ".pdf"]);

// Defensive limits against zip bombs. The upload route caps compressed bytes;
// these cap what the archive expands to.
const MAX_ZIP_ENTRIES = 2000;
const MAX_FILE_UNCOMPRESSED = 10 * 1024 * 1024; // 10 MB per file
const MAX_TOTAL_UNCOMPRESSED = 50 * 1024 * 1024; // 50 MB total
const BINARY_EXTENSIONS = new Set([
  ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".bmp",
  ".zip", ".gz", ".woff", ".woff2", ".ttf", ".eot",
  ".mp4", ".mov", ".mp3", ".wav", ".pdf",
]);

export interface ExtractedFile {
  path: string;
  size: number;
  type: string;
  extracted: boolean;
  text: string;
}

export interface ExtractedArchive {
  text: string;
  files: ExtractedFile[];
}

interface CentralEntry {
  fileName: string;
  compression: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

export function extractTextFromZipBuffer(buffer: Buffer): ExtractedArchive {
  const entries = readZipEntries(buffer);
  assertEntryLimits(entries);
  const files: ExtractedFile[] = [];
  const parts: string[] = [];

  for (const entry of entries) {
    if (entry.fileName.endsWith("/")) continue;
    const ext = extensionOf(entry.fileName);
    const type = ext ? ext.slice(1) : "file";

    let bytes: Buffer | null = null;
    try {
      bytes = readZipFile(buffer, entry);
    } catch {
      files.push({ path: entry.fileName, size: entry.uncompressedSize, type, extracted: false, text: "" });
      continue;
    }

    if (!bytes) {
      files.push({ path: entry.fileName, size: entry.uncompressedSize, type, extracted: false, text: "" });
      continue;
    }

    const text = textFromBytes(entry.fileName, bytes);
    const extracted = text.trim().length > 0;
    files.push({
      path: entry.fileName,
      size: bytes.length,
      type,
      extracted,
      text,
    });
    if (extracted) {
      parts.push(`\n--- FILE: ${entry.fileName} ---\n${text.trim()}`);
    }
  }

  return { text: parts.join("\n"), files };
}

export function extractPlainText(fileName: string, buffer: Buffer): string {
  return extractArchive(fileName, buffer).text;
}

export function extractArchive(fileName: string, buffer: Buffer): ExtractedArchive {
  const ext = extensionOf(fileName);

  if (ext === ".zip") {
    return extractTextFromZipBuffer(buffer);
  }

  const text = textFromBytes(fileName, buffer);
  return {
    text,
    files: [{
      path: fileName,
      size: buffer.length,
      type: ext ? ext.slice(1) : "file",
      extracted: text.trim().length > 0,
      text,
    }],
  };
}

function textFromBytes(fileName: string, bytes: Buffer): string {
  const ext = extensionOf(fileName);

  if (ext === ".docx") {
    return extractDocxText(bytes);
  }
  if (ext === ".pdf") {
    return extractPdfText(bytes);
  }
  if (BINARY_EXTENSIONS.has(ext)) {
    return "";
  }
  if (TEXT_EXTENSIONS.has(ext) || DOCUMENT_EXTENSIONS.has(ext) === false && looksLikeUtf8Text(bytes)) {
    if (ext === ".html" || ext === ".htm" || ext === ".xml") {
      return stripTags(bytes.toString("utf8"));
    }
    if (ext === ".rtf") {
      return stripRtf(bytes.toString("utf8"));
    }
    return bytes.toString("utf8");
  }
  if (DOCUMENT_EXTENSIONS.has(ext)) {
    return "";
  }
  return looksLikeUtf8Text(bytes) ? bytes.toString("utf8") : "";
}

function extractDocxText(bytes: Buffer): string {
  try {
    const inner = extractTextFromZipBuffer(bytes);
    const document = inner.files.find((file) => file.path.replace(/\\/g, "/").endsWith("word/document.xml"));
    if (!document?.text) return "";
    return stripDocxXml(document.text);
  } catch {
    return "";
  }
}

function stripDocxXml(xml: string): string {
  return xml
    .replace(/<w:tab\b[^/]*\/>/g, "\t")
    .replace(/<w:br\b[^/]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function extractPdfText(bytes: Buffer): string {
  const raw = bytes.toString("latin1");
  const chunks: string[] = [];
  const literal = /\(((?:\\.|[^\\)])*)\)\s*Tj/g;
  let match: RegExpExecArray | null;
  while ((match = literal.exec(raw))) {
    const decoded = match[1]
      .replace(/\\n/g, "\n")
      .replace(/\\r/g, "\n")
      .replace(/\\t/g, "\t")
      .replace(/\\([()\\])/g, "$1");
    if (decoded.trim()) chunks.push(decoded);
  }
  const arrayOp = /\[(.*?)\]\s*TJ/g;
  while ((match = arrayOp.exec(raw))) {
    const parts = [...match[1].matchAll(/\((?:\\.|[^\\)])*\)/g)].map((item) =>
      item[0].slice(1, -1).replace(/\\([()\\])/g, "$1"),
    );
    const joined = parts.join("");
    if (joined.trim()) chunks.push(joined);
  }
  return chunks.join(" ").replace(/[ \t]{2,}/g, " ").replace(/\s+\n/g, "\n").trim();
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

function stripRtf(rtf: string): string {
  return rtf
    .replace(/\\par[d]?/g, "\n")
    .replace(/\\'[0-9a-fA-F]{2}/g, " ")
    .replace(/\\[a-zA-Z]+-?\d* ?/g, "")
    .replace(/[{}]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function looksLikeUtf8Text(bytes: Buffer): boolean {
  if (bytes.length === 0) return false;
  const sample = bytes.subarray(0, Math.min(bytes.length, 800));
  let suspicious = 0;
  for (const byte of sample) {
    if (byte === 0) return false;
    if (byte < 9 || (byte > 13 && byte < 32)) suspicious += 1;
  }
  return suspicious / sample.length < 0.08;
}

function extensionOf(fileName: string): string {
  const base = fileName.split("/").pop() ?? fileName;
  const dot = base.lastIndexOf(".");
  return dot >= 0 ? base.slice(dot).toLowerCase() : "";
}

function assertEntryLimits(entries: CentralEntry[]): void {
  if (entries.length > MAX_ZIP_ENTRIES) {
    throw new Error(`Archive contains too many entries (max ${MAX_ZIP_ENTRIES})`);
  }
  let total = 0;
  for (const entry of entries) {
    if (entry.uncompressedSize > MAX_FILE_UNCOMPRESSED) {
      throw new Error(`Archive entry "${entry.fileName}" is too large (max ${MAX_FILE_UNCOMPRESSED} bytes uncompressed)`);
    }
    total += entry.uncompressedSize;
  }
  if (total > MAX_TOTAL_UNCOMPRESSED) {
    throw new Error(`Archive expands to too much data (max ${MAX_TOTAL_UNCOMPRESSED} bytes)`);
  }
}

function readZipEntries(buffer: Buffer): CentralEntry[] {
  const eocd = findEocd(buffer);
  if (!eocd) return readLocalEntriesFallback(buffer);

  const entries: CentralEntry[] = [];
  let offset = eocd.cdOffset;
  for (let i = 0; i < eocd.cdEntries && offset + 46 <= buffer.length; i += 1) {
    if (buffer.readUInt32LE(offset) !== CENTRAL_DIRECTORY) break;
    const compression = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const uncompressedSize = buffer.readUInt32LE(offset + 24);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localHeaderOffset = buffer.readUInt32LE(offset + 42);
    const nameStart = offset + 46;
    const nameEnd = nameStart + nameLength;
    if (nameEnd > buffer.length) break;
    entries.push({
      fileName: buffer.subarray(nameStart, nameEnd).toString("utf8"),
      compression,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });
    offset = nameEnd + extraLength + commentLength;
  }
  return entries;
}

function findEocd(buffer: Buffer): { cdOffset: number; cdEntries: number } | null {
  const maxScan = Math.min(buffer.length, 65557);
  for (let i = buffer.length - 22; i >= buffer.length - maxScan; i -= 1) {
    if (i < 0) break;
    if (buffer.readUInt32LE(i) !== EOCD) continue;
    return {
      cdEntries: buffer.readUInt16LE(i + 10),
      cdOffset: buffer.readUInt32LE(i + 16),
    };
  }
  return null;
}

function readZipFile(buffer: Buffer, entry: CentralEntry): Buffer | null {
  const offset = entry.localHeaderOffset;
  if (offset + 30 > buffer.length) return null;
  if (buffer.readUInt32LE(offset) !== LOCAL_FILE_HEADER) return null;

  const nameLength = buffer.readUInt16LE(offset + 26);
  const extraLength = buffer.readUInt16LE(offset + 28);
  const dataStart = offset + 30 + nameLength + extraLength;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > buffer.length) return null;

  const compressed = buffer.subarray(dataStart, dataEnd);
  if (entry.compression === 0) {
    if (compressed.length > MAX_FILE_UNCOMPRESSED) {
      throw new Error(`Archive entry "${entry.fileName}" is too large`);
    }
    return Buffer.from(compressed);
  }
  if (entry.compression === 8) {
    // Cap the output even if the stored uncompressed size is forged.
    return inflateRawSync(compressed, { maxOutputLength: MAX_FILE_UNCOMPRESSED });
  }
  return null;
}

function readLocalEntriesFallback(buffer: Buffer): CentralEntry[] {
  const entries: CentralEntry[] = [];
  let offset = 0;
  while (offset + 30 <= buffer.length) {
    if (buffer.readUInt32LE(offset) !== LOCAL_FILE_HEADER) break;
    const compression = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const uncompressedSize = buffer.readUInt32LE(offset + 22);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const extraLength = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const nameEnd = nameStart + nameLength;
    if (nameEnd > buffer.length) break;
    entries.push({
      fileName: buffer.subarray(nameStart, nameEnd).toString("utf8"),
      compression,
      compressedSize,
      uncompressedSize,
      localHeaderOffset: offset,
    });
    offset = nameEnd + extraLength + compressedSize;
  }
  return entries;
}
