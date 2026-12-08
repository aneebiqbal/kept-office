import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { DocArticle } from "@/components/docs/doc-article";
import { getDoc, getNavigation, getNavigationSlugs } from "@/lib/docs/source";

/** Only the slugs listed in the navigation manifest are routable. */
export const dynamicParams = false;

export function generateStaticParams() {
  return getNavigationSlugs().map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const doc = getDoc(slug);
  if (!doc) return {};

  const title = `${doc.title} — Kept Docs`;

  return {
    title: { absolute: title },
    description: doc.description,
    alternates: { canonical: doc.href },
    openGraph: {
      type: "article",
      title,
      description: doc.description,
      url: doc.href,
      siteName: "Kept",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description: doc.description,
    },
  };
}

export default async function DocPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const navigation = getNavigation();

  // The landing document lives at /docs; /docs/<landing> redirects to it.
  if (slug === navigation.landing) redirect("/docs");

  const doc = getDoc(slug);
  if (!doc) notFound();

  return <DocArticle doc={doc} />;
}
