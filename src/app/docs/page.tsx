import type { Metadata } from "next";

import { DocArticle } from "@/components/docs/doc-article";
import { getLandingDoc } from "@/lib/docs/source";

export function generateMetadata(): Metadata {
  const doc = getLandingDoc();
  return {
    title: { absolute: `${doc.title} — Kept Docs` },
    description: doc.description,
    alternates: { canonical: "/docs" },
    openGraph: {
      type: "article",
      title: `${doc.title} — Kept Docs`,
      description: doc.description,
      url: "/docs",
      siteName: "Kept",
    },
    twitter: {
      card: "summary_large_image",
      title: `${doc.title} — Kept Docs`,
      description: doc.description,
    },
  };
}

export default function DocsIndexPage() {
  const doc = getLandingDoc();
  return <DocArticle doc={doc} />;
}
