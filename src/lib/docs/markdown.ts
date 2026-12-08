/**
 * A focused Markdown parser for the KEPT user documentation.
 *
 * The docs corpus is written in a small, well-understood subset of Markdown:
 * ATX headings, paragraphs, GFM tables, ordered/unordered lists (one level of
 * nesting), fenced code blocks, blockquote callouts (Note / Tip / Warning) and
 * a trailing `**Next:**` pointer.
 *
 * The parser produces a typed block tree rather than an HTML string. Rendering
 * to React elements keeps user content out of `dangerouslySetInnerHTML`, lets
 * internal links use `next/link`, and gives code blocks a place to hang a copy
 * button.
 */

export type Inline =
  | { type: "text"; value: string }
  | { type: "strong"; children: Inline[] }
  | { type: "em"; children: Inline[] }
  | { type: "code"; value: string }
  | { type: "link"; href: string; children: Inline[] }
  | { type: "break" };

export type ListItem = { blocks: Block[] };

export type TableAlign = "left" | "center" | "right" | null;

export type CalloutKind = "note" | "tip" | "warning";

export type Block =
  | { type: "heading"; level: number; inline: Inline[]; text: string; id: string }
  | { type: "paragraph"; inline: Inline[]; text: string; lead: boolean }
  | { type: "code"; lang: string | null; value: string }
  | { type: "list"; ordered: boolean; start: number; items: ListItem[] }
  | { type: "table"; head: Inline[][]; align: TableAlign[]; rows: Inline[][][] }
  | { type: "quote"; callout: CalloutKind | null; blocks: Block[] }
  | { type: "hr" }
  | { type: "next"; label: string; href: string; description: string };

export interface Heading {
  id: string;
  text: string;
  level: number;
}

/* ------------------------------------------------------------------ */
/* Slugs                                                               */
/* ------------------------------------------------------------------ */

/**
 * Turn heading text into a URL fragment. Kept deliberately conservative:
 * lowercase, letters and numbers only, words joined by single dashes.
 */
export function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

/** Assigns unique ids to headings, de-duplicating repeated titles. */
class Slugger {
  private readonly seen = new Map<string, number>();

  slug(text: string): string {
    const base = slugify(text) || "section";
    const count = this.seen.get(base) ?? 0;
    this.seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count + 1}`;
  }
}

/* ------------------------------------------------------------------ */
/* Inline parsing                                                      */
/* ------------------------------------------------------------------ */

const LINK_RE = /^\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/;

function isWordChar(ch: string | undefined): boolean {
  return !!ch && /[\p{L}\p{N}]/u.test(ch);
}

/**
 * Parse inline markup: code spans, strong, emphasis, links and hard breaks.
 * Unterminated delimiters are kept as literal text, which is what Markdown
 * readers do and keeps a stray `**` from swallowing the rest of a line.
 */
export function parseInline(source: string): Inline[] {
  const out: Inline[] = [];
  let buffer = "";
  let i = 0;

  const flush = () => {
    if (buffer) {
      out.push({ type: "text", value: buffer });
      buffer = "";
    }
  };

  while (i < source.length) {
    const ch = source[i]!;

    // Backslash escape.
    if (ch === "\\" && i + 1 < source.length) {
      buffer += source[i + 1];
      i += 2;
      continue;
    }

    // Hard break (two trailing spaces before the newline).
    if (ch === " " && source[i + 1] === " " && (i + 2 >= source.length || source[i + 2] === "\n")) {
      while (buffer.endsWith(" ")) buffer = buffer.slice(0, -1);
      flush();
      out.push({ type: "break" });
      i += 2;
      continue;
    }

    // Code span.
    if (ch === "`") {
      const end = source.indexOf("`", i + 1);
      if (end !== -1) {
        flush();
        out.push({ type: "code", value: source.slice(i + 1, end).trim() });
        i = end + 1;
        continue;
      }
    }

    // Strong.
    if (ch === "*" && source[i + 1] === "*") {
      const end = source.indexOf("**", i + 2);
      if (end !== -1) {
        flush();
        out.push({ type: "strong", children: parseInline(source.slice(i + 2, end)) });
        i = end + 2;
        continue;
      }
    }

    // Emphasis. `_` only counts at a word boundary so identifiers such as
    // `DATABASE_URL_UNPOOLED` keep their underscores.
    if (ch === "*" || ch === "_") {
      const intraword = ch === "_" && isWordChar(source[i - 1]);
      if (!intraword) {
        const close = findEmphasisEnd(source, i, ch);
        if (close !== -1) {
          flush();
          out.push({ type: "em", children: parseInline(source.slice(i + 1, close)) });
          i = close + 1;
          continue;
        }
      }
    }

    // Link.
    if (ch === "[") {
      const match = LINK_RE.exec(source.slice(i));
      if (match) {
        flush();
        out.push({
          type: "link",
          href: match[2]!,
          children: parseInline(match[1] ?? ""),
        });
        i += match[0].length;
        continue;
      }
    }

    buffer += ch;
    i += 1;
  }

  flush();
  return out;
}

/** Locate the closing delimiter for an emphasis run. */
function findEmphasisEnd(source: string, start: number, delimiter: string): number {
  let i = start + 1;
  while (i < source.length) {
    if (source[i] === "\\") {
      i += 2;
      continue;
    }
    if (source[i] === "`") {
      const end = source.indexOf("`", i + 1);
      i = end === -1 ? i + 1 : end + 1;
      continue;
    }
    if (source[i] === delimiter && source[i + 1] !== delimiter) {
      // The closing delimiter must not be followed by a word character when
      // the delimiter is `_`.
      if (delimiter === "_" && isWordChar(source[i + 1])) {
        i += 1;
        continue;
      }
      // ...and must not be preceded by whitespace.
      if (/\s/.test(source[i - 1] ?? " ")) {
        i += 1;
        continue;
      }
      return i;
    }
    i += 1;
  }
  return -1;
}

/** Flatten inline content to plain text (used for TOC labels and search). */
export function inlineToText(inline: Inline[]): string {
  return inline
    .map((node) => {
      switch (node.type) {
        case "text":
          return node.value;
        case "code":
          return node.value;
        case "strong":
        case "em":
          return inlineToText(node.children);
        case "link":
          return inlineToText(node.children);
        case "break":
          return " ";
      }
    })
    .join("");
}

/* ------------------------------------------------------------------ */
/* Block parsing                                                       */
/* ------------------------------------------------------------------ */

const FENCE_RE = /^(`{3,}|~{3,})\s*([\w+#.-]*)\s*$/;
const HEADING_RE = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR_RE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const QUOTE_RE = /^>\s?(.*)$/;
const LIST_RE = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const TABLE_DIVIDER_RE = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;
const NEXT_RE = /^\*\*Next:\*\*\s*\[([^\]]+)\]\(([^)]+)\)\s*(?:[—–-]\s*)?(.*)$/;

function leadingSpaces(line: string): number {
  const match = /^[ \t]*/.exec(line);
  return match ? match[0].length : 0;
}

function isBlockStart(line: string): boolean {
  return (
    FENCE_RE.test(line) ||
    HEADING_RE.test(line) ||
    HR_RE.test(line) ||
    QUOTE_RE.test(line) ||
    LIST_RE.test(line) ||
    line.includes("|")
  );
}

/** Split a table row on pipes, ignoring pipes inside code spans. */
function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  const cells: string[] = [];
  let current = "";
  let inCode = false;

  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i]!;
    if (ch === "`") {
      inCode = !inCode;
      current += ch;
      continue;
    }
    if (ch === "|" && !inCode) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function parseAlignments(row: string[]): TableAlign[] {
  return row.map((cell) => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    if (left) return "left";
    return null;
  });
}

function isTableStart(lines: string[], index: number): boolean {
  const line = lines[index]!;
  const next = lines[index + 1];
  if (!next) return false;
  if (!line.includes("|")) return false;
  if (!TABLE_DIVIDER_RE.test(next)) return false;
  return splitTableRow(line).length === splitTableRow(next).length;
}

/**
 * Parse a Markdown document into a block tree.
 */
export function parseMarkdown(source: string): Block[] {
  const lines = source.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const slugger = new Slugger();
  const blocks = parseBlocks(lines, slugger);

  // The paragraph straight after the H1 is the page summary — mark it so the
  // renderer can style it as a lead.
  const h1Index = blocks.findIndex(
    (block) => block.type === "heading" && block.level === 1,
  );
  if (h1Index !== -1 && blocks[h1Index + 1]?.type === "paragraph") {
    (blocks[h1Index + 1] as { lead: boolean }).lead = true;
  }

  return blocks;
}

function parseBlocks(lines: string[], slugger: Slugger): Block[] {
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i]!;

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Fenced code block.
    const fence = FENCE_RE.exec(line);
    if (fence) {
      const marker = fence[1]![0]!;
      const length = fence[1]!.length;
      const lang = fence[2] ? fence[2].toLowerCase() : null;
      const buffer: string[] = [];
      i += 1;
      while (i < lines.length) {
        const closing = new RegExp(`^\\s*\\${marker}{${length},}\\s*$`).test(lines[i]!);
        if (closing) {
          i += 1;
          break;
        }
        buffer.push(lines[i]!);
        i += 1;
      }
      blocks.push({ type: "code", lang, value: buffer.join("\n") });
      continue;
    }

    // ATX heading.
    const heading = HEADING_RE.exec(line);
    if (heading) {
      const level = heading[1]!.length;
      const inline = parseInline(heading[2] ?? "");
      const text = inlineToText(inline);
      blocks.push({ type: "heading", level, inline, text, id: slugger.slug(text) });
      i += 1;
      continue;
    }

    // Thematic break.
    if (HR_RE.test(line)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Blockquote / callout.
    if (QUOTE_RE.test(line)) {
      const buffer: string[] = [];
      while (i < lines.length) {
        const match = QUOTE_RE.exec(lines[i]!);
        if (!match) break;
        buffer.push(match[1] ?? "");
        i += 1;
      }
      blocks.push(parseQuote(buffer, slugger));
      continue;
    }

    // Table.
    if (isTableStart(lines, i)) {
      const head = splitTableRow(lines[i]!);
      const align = parseAlignments(splitTableRow(lines[i + 1]!));
      i += 2;
      const rows: Inline[][][] = [];
      while (i < lines.length && lines[i]!.trim() && lines[i]!.includes("|")) {
        const cells = splitTableRow(lines[i]!);
        rows.push(cells.map((cell) => parseInline(cell)));
        i += 1;
      }
      blocks.push({
        type: "table",
        head: head.map((cell) => parseInline(cell)),
        align,
        rows,
      });
      continue;
    }

    // List.
    if (LIST_RE.test(line)) {
      const [block, next] = parseList(lines, i, slugger);
      blocks.push(block);
      i = next;
      continue;
    }

    // Paragraph.
    const paragraphLines: string[] = [line];
    i += 1;
    while (i < lines.length && lines[i]!.trim() && !isBlockStart(lines[i]!)) {
      paragraphLines.push(lines[i]!);
      i += 1;
    }
    const raw = paragraphLines.map((l) => l.trim()).join("\n");
    const nextMatch = NEXT_RE.exec(raw.replace(/\n/g, " "));
    if (nextMatch) {
      blocks.push({
        type: "next",
        label: nextMatch[1]!.trim(),
        href: nextMatch[2]!.trim(),
        description: (nextMatch[3] ?? "").trim(),
      });
      continue;
    }
    const inline = parseInline(raw.replace(/\n/g, " "));
    blocks.push({
      type: "paragraph",
      inline,
      text: inlineToText(inline),
      lead: false,
    });
  }

  return blocks;
}

function parseQuote(buffer: string[], slugger: Slugger): Block {
  const joined = buffer.join("\n").trim();
  const calloutMatch = /^\*\*(Note|Tip|Warning)\*\*\s*:?\s*([\s\S]*)$/.exec(joined);

  if (calloutMatch) {
    const kind = calloutMatch[1]!.toLowerCase() as CalloutKind;
    const rest = calloutMatch[2]!.trim();
    const inline = parseInline(rest);
    const blocks: Block[] = [];
    if (inline.length) {
      blocks.push({ type: "paragraph", inline, text: inlineToText(inline), lead: false });
    }
    return { type: "quote", callout: kind, blocks };
  }

  return {
    type: "quote",
    callout: null,
    blocks: parseBlocks(buffer, slugger),
  };
}

function parseList(lines: string[], start: number, slugger: Slugger): [Block, number] {
  const first = LIST_RE.exec(lines[start]!)!;
  const baseIndent = first[1]!.length;
  const ordered = /\d/.test(first[2]!);
  const startNumber = ordered ? parseInt(first[2]!, 10) : 1;
  const items: ListItem[] = [];
  let i = start;

  while (i < lines.length) {
    const match = LIST_RE.exec(lines[i]!);
    if (!match) break;

    const indent = match[1]!.length;
    if (indent < baseIndent) break;
    if (indent > baseIndent) break;
    if (/\d/.test(match[2]!) !== ordered) break;

    const markerLength = match[2]!.length;
    const rest = lines[i]!.slice(indent + markerLength);
    const spaces = /^[ \t]*/.exec(rest)?.[0].length ?? 0;
    const contentIndent = indent + markerLength + Math.max(spaces, 1);

    const itemLines: string[] = [lines[i]!.slice(Math.min(contentIndent, lines[i]!.length))];
    i += 1;

    while (i < lines.length) {
      const current = lines[i]!;
      if (!current.trim()) {
        // A blank line only continues the list when a deeper-indented item
        // follows it.
        let look = i;
        while (look < lines.length && !lines[look]!.trim()) look += 1;
        if (look < lines.length && leadingSpaces(lines[look]!) >= contentIndent) {
          for (let blank = i; blank < look; blank += 1) itemLines.push("");
          i = look;
          continue;
        }
        break;
      }
      if (leadingSpaces(current) >= contentIndent) {
        itemLines.push(current.slice(contentIndent));
        i += 1;
        continue;
      }
      if (LIST_RE.test(current)) break;
      // Lazy continuation of the current paragraph.
      itemLines.push(current.trim());
      i += 1;
    }

    items.push({ blocks: parseBlocks(itemLines, slugger) });
  }

  return [{ type: "list", ordered, start: startNumber, items }, i];
}

/** Collect the H2/H3 headings of a document, in order. */
export function extractHeadings(blocks: Block[]): Heading[] {
  const headings: Heading[] = [];
  for (const block of blocks) {
    if (block.type === "heading" && (block.level === 2 || block.level === 3)) {
      headings.push({ id: block.id, text: block.text, level: block.level });
    }
  }
  return headings;
}
