import type { Metadata } from "next";

import { DocsShell } from "@/components/docs/docs-shell";
import { getNavigation, getSearchIndex } from "@/lib/docs/source";

import "./docs.css";

export const metadata: Metadata = {
  title: { absolute: "Documentation — Kept" },
  description:
    "How to use Kept: getting started, workspace setup, the daily loop, projects, weekly plans, client communication, reporting, and the security guarantees behind it all.",
  alternates: { canonical: "/docs" },
  openGraph: {
    type: "website",
    title: "Documentation — Kept",
    description:
      "How to use Kept: getting started, workspace setup, the daily loop, projects, weekly plans, client communication, reporting, and the security guarantees behind it all.",
    url: "/docs",
    siteName: "Kept",
  },
  twitter: {
    card: "summary_large_image",
    title: "Documentation — Kept",
    description:
      "How to use Kept: getting started, workspace setup, the daily loop, projects, weekly plans, client communication, reporting, and the security guarantees behind it all.",
  },
};

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  const navigation = getNavigation();
  const searchEntries = getSearchIndex();

  return (
    <DocsShell
      groups={navigation.groups}
      landing={navigation.landing}
      searchEntries={searchEntries}
    >
      {children}
    </DocsShell>
  );
}
