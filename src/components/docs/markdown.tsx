import Link from "next/link";
import { AlertTriangle, Info, Lightbulb } from "lucide-react";
import type { CSSProperties } from "react";

import type { Block, Inline } from "@/lib/docs/markdown";
import { docHref } from "@/lib/docs/source";
import { CopyButton } from "./copy-button";

/**
 * Renders the documentation block tree as React elements.
 *
 * Content is never passed through `dangerouslySetInnerHTML`, so a document
 * cannot inject markup into the page, and internal links resolve through
 * `next/link` for client-side navigation.
 */

const CALLOUTS = {
  note: { label: "Note", Icon: Info, className: "docs-callout-note" },
  tip: { label: "Tip", Icon: Lightbulb, className: "docs-callout-tip" },
  warning: { label: "Warning", Icon: AlertTriangle, className: "docs-callout-warning" },
} as const;

function alignStyle(align: string | null | undefined): CSSProperties | undefined {
  if (!align) return undefined;
  return { textAlign: align } as CSSProperties;
}

/* ------------------------------------------------------------------ */
/* Inline                                                              */
/* ------------------------------------------------------------------ */

function InlineLink({ href, children }: { href: string; children: React.ReactNode }) {
  if (href.startsWith("./")) {
    const [path, hash] = href.split("#");
    const slug = (path ?? "").replace(/^\.\//, "");
    return (
      <Link href={`${docHref(slug)}${hash ? `#${hash}` : ""}`}>{children}</Link>
    );
  }
  if (href.startsWith("#")) {
    return <a href={href}>{children}</a>;
  }
  if (href.startsWith("/")) {
    return <Link href={href}>{children}</Link>;
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function renderInline(nodes: Inline[], key = "i"): React.ReactNode[] {
  return nodes.map((node, index) => {
    const k = `${key}-${index}`;
    switch (node.type) {
      case "text":
        return <span key={k}>{node.value}</span>;
      case "strong":
        return <strong key={k}>{renderInline(node.children, k)}</strong>;
      case "em":
        return <em key={k}>{renderInline(node.children, k)}</em>;
      case "code":
        return <code key={k}>{node.value}</code>;
      case "break":
        return <br key={k} />;
      case "link":
        return (
          <InlineLink key={k} href={node.href}>
            {renderInline(node.children, k)}
          </InlineLink>
        );
    }
  });
}

/* ------------------------------------------------------------------ */
/* Blocks                                                              */
/* ------------------------------------------------------------------ */

function HeadingView({ block }: { block: Extract<Block, { type: "heading" }> }) {
  const Tag = `h${Math.min(block.level, 4)}` as "h1" | "h2" | "h3" | "h4";
  return (
    <Tag id={block.id}>
      {renderInline(block.inline, `h-${block.id}`)}
      <a
        href={`#${block.id}`}
        className="docs-anchor"
        aria-label={`Link to section: ${block.text}`}
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
      </a>
    </Tag>
  );
}

function CodeView({ block }: { block: Extract<Block, { type: "code" }> }) {
  return (
    <div className="docs-code">
      <div className="docs-code-header">
        <span className="docs-code-lang">{block.lang ?? "code"}</span>
        <CopyButton value={block.value} />
      </div>
      <pre>
        <code>{block.value}</code>
      </pre>
    </div>
  );
}

function TableView({ block }: { block: Extract<Block, { type: "table" }> }) {
  return (
    <div className="docs-table-wrap">
      <table className="docs-table">
        <thead>
          <tr>
            {block.head.map((cell, index) => (
              <th key={index} style={alignStyle(block.align[index])}>
                {renderInline(cell, `th-${index}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((row, rowIndex) => (
            <tr key={rowIndex}>
              {row.map((cell, cellIndex) => (
                <td key={cellIndex} style={alignStyle(block.align[cellIndex])}>
                  {renderInline(cell, `td-${rowIndex}-${cellIndex}`)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function QuoteView({ block }: { block: Extract<Block, { type: "quote" }> }) {
  if (!block.callout) {
    return (
      <blockquote>
        {block.blocks.map((child, index) => (
          <BlockView key={index} block={child} />
        ))}
      </blockquote>
    );
  }

  const { label, Icon, className } = CALLOUTS[block.callout];
  return (
    <blockquote className={`docs-callout ${className}`}>
      <Icon size={16} className="docs-callout-icon" aria-hidden="true" />
      <div>
        <p className="docs-callout-label">{label}</p>
        {block.blocks.map((child, index) => (
          <BlockView key={index} block={child} />
        ))}
      </div>
    </blockquote>
  );
}

function ListView({ block }: { block: Extract<Block, { type: "list" }> }) {
  const Tag = block.ordered ? "ol" : "ul";
  return (
    <Tag start={block.ordered ? block.start : undefined}>
      {block.items.map((item, index) => (
        <li key={index}>
          {item.blocks.map((child, childIndex) => (
            <BlockView key={childIndex} block={child} />
          ))}
        </li>
      ))}
    </Tag>
  );
}

function BlockView({ block }: { block: Block }) {
  switch (block.type) {
    case "heading":
      return <HeadingView block={block} />;
    case "paragraph":
      return (
        <p className={block.lead ? "docs-lead" : undefined}>{renderInline(block.inline)}</p>
      );
    case "code":
      return <CodeView block={block} />;
    case "list":
      return <ListView block={block} />;
    case "table":
      return <TableView block={block} />;
    case "quote":
      return <QuoteView block={block} />;
    case "hr":
      return <hr />;
    case "next":
      // Rendered by the pager at the foot of the page.
      return null;
  }
}

/* ------------------------------------------------------------------ */
/* Entry point                                                         */
/* ------------------------------------------------------------------ */

export function MarkdownContent({ blocks }: { blocks: Block[] }) {
  return (
    <div className="docs-prose">
      {blocks.map((block, index) => (
        <BlockView key={index} block={block} />
      ))}
    </div>
  );
}
