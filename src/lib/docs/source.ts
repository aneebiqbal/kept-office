/**
 * Build-time access to the user documentation.
 *
 * The Markdown files in `docs/user` and the navigation manifest are read from
 * disk while the pages are rendered (statically, at build time). Nothing in
 * this module touches the database or the request, so the docs stay
 * completely independent of the application runtime.
 */

import fs from "node:fs";
import path from "node:path";

import {
  extractHeadings,
  parseMarkdown,
  type Block,
  type Heading,
} from "./markdown";

export interface DocFrontMatter {
  title: string;
  description: string;
}

export interface NavItem {
  title: string;
  href: string;
}

export interface NavGroup {
  title: string;
  items: NavItem[];
}

export interface DocsNavigation {
  title: string;
  description: string;
  landing: string;
  groups: NavGroup[];
}

export interface DocPage {
  slug: string;
  href: string;
  title: string;
  description: string;
  blocks: Block[];
  headings: Heading[];
  next: { label: string; href: string; description: string } | null;
}

export interface SearchEntry {
  slug: string;
  href: string;
  title: string;
  description: string;
  headings: { id: string; text: string; level: number }[];
}

const DOCS_DIR = path.join(process.cwd(), "docs", "user");
const NAV_FILE = path.join(DOCS_DIR, "navigation.json");

/** Cache: the same documents are read by the layout, the index and each page. */
const cache = new Map<string, DocPage>();
let navigationCache: DocsNavigation | null = null;

/* ------------------------------------------------------------------ */
/* Front matter                                                        */
/* ------------------------------------------------------------------ */

/**
 * Split a leading `---` YAML block from the document body. Only the flat
 * `key: value` pairs the docs use are supported, which keeps the dependency
 * surface at zero.
 */
export function splitFrontMatter(source: string): {
  data: Record<string, string>;
  body: string;
} {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source);
  if (!match) return { data: {}, body: source };

  const data: Record<string, string> = {};
  for (const line of (match[1] ?? "").split(/\r?\n/)) {
    const separator = line.indexOf(":");
    if (separator === -1) continue;
    const key = line.slice(0, separator).trim();
    if (!key) continue;
    let value = line.slice(separator + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length > 1) ||
      (value.startsWith("'") && value.endsWith("'") && value.length > 1)
    ) {
      value = value.slice(1, -1);
    }
    data[key] = value;
  }

  return { data, body: source.slice(match[0].length) };
}

/* ------------------------------------------------------------------ */
/* Navigation                                                          */
/* ------------------------------------------------------------------ */

export function getNavigation(): DocsNavigation {
  if (navigationCache) return navigationCache;
  const raw = fs.readFileSync(NAV_FILE, "utf8");
  navigationCache = JSON.parse(raw) as DocsNavigation;
  return navigationCache;
}

/** Every slug in the navigation, flattened and in reading order. */
export function getNavigationSlugs(): string[] {
  return getNavigation()
    .groups.flatMap((group) => group.items.map((item) => item.href))
    .filter((slug, index, all) => all.indexOf(slug) === index);
}

/** Resolve a documentation href (a slug) to its public route. */
export function docHref(slug: string): string {
  const navigation = getNavigation();
  if (slug === navigation.landing) return "/docs";
  return `/docs/${slug}`;
}

/* ------------------------------------------------------------------ */
/* Documents                                                           */
/* ------------------------------------------------------------------ */

function readDoc(slug: string): DocPage | null {
  if (cache.has(slug)) return cache.get(slug)!;

  let source: string;
  try {
    source = fs.readFileSync(path.join(DOCS_DIR, `${slug}.md`), "utf8");
  } catch {
    return null;
  }

  const { data, body } = splitFrontMatter(source);
  const blocks = parseMarkdown(body);

  let next: DocPage["next"] = null;
  for (const block of blocks) {
    if (block.type === "next") {
      next = { label: block.label, href: block.href, description: block.description };
      break;
    }
  }

  const page: DocPage = {
    slug,
    href: docHref(slug),
    title: data.title ?? slug,
    description: data.description ?? "",
    blocks,
    headings: extractHeadings(blocks),
    next,
  };

  cache.set(slug, page);
  return page;
}

/** Load one document by slug, or `null` when it does not exist. */
export function getDoc(slug: string): DocPage | null {
  return readDoc(slug);
}

/** Load the landing document. */
export function getLandingDoc(): DocPage {
  const landing = getNavigation().landing;
  return readDoc(landing) ?? readDoc("index")!;
}

/** All documents, in navigation order. */
export function getAllDocs(): DocPage[] {
  return getNavigationSlugs()
    .map((slug) => readDoc(slug))
    .filter((doc): doc is DocPage => doc !== null);
}

/**
 * The document that should precede `slug` in reading order, and the one that
 * should follow it. The "next" pointer comes from the document's own
 * `**Next:**` line; "previous" is the previous entry in the navigation.
 */
export function getDocNeighbours(slug: string): {
  previous: { slug: string; title: string } | null;
  next: { slug: string; title: string; description: string } | null;
} {
  const slugs = getNavigationSlugs();
  const index = slugs.indexOf(slug);
  const doc = readDoc(slug);

  const previous =
    index > 0
      ? (() => {
          const previousSlug = slugs[index - 1]!;
          return { slug: previousSlug, title: readDoc(previousSlug)?.title ?? previousSlug };
        })()
      : null;

  let next: { slug: string; title: string; description: string } | null = null;
  if (doc?.next) {
    const targetSlug = doc.next.href.replace(/^\.\//, "");
    next = {
      slug: targetSlug,
      title: readDoc(targetSlug)?.title ?? doc.next.label,
      description: doc.next.description,
    };
  } else if (index !== -1 && index < slugs.length - 1) {
    const nextSlug = slugs[index + 1]!;
    next = {
      slug: nextSlug,
      title: readDoc(nextSlug)?.title ?? nextSlug,
      description: "",
    };
  }

  return { previous, next };
}

/* ------------------------------------------------------------------ */
/* Search index                                                        */
/* ------------------------------------------------------------------ */

export function getSearchIndex(): SearchEntry[] {
  return getAllDocs().map((doc) => ({
    slug: doc.slug,
    href: doc.href,
    title: doc.title,
    description: doc.description,
    headings: doc.headings.map((heading) => ({
      id: heading.id,
      text: heading.text,
      level: heading.level,
    })),
  }));
}
