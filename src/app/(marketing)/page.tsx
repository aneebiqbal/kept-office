import type { Metadata } from "next";
import dynamic from "next/dynamic";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { Hero } from "@/components/marketing/hero";
import { Principles } from "@/components/marketing/principles";
import { FinalCta } from "@/components/marketing/final-cta";
import { MarketingFooter } from "@/components/marketing/footer";

// Below-fold sections are code-split: server-rendered HTML ships immediately,
// the animation/interaction JS hydrates after the initial load. If a chunk
// ever fails, each section still reads completely as static content.
const ProblemSequence = dynamic(() =>
  import("@/components/marketing/problem-sequence").then((m) => m.ProblemSequence),
);
const KnowledgeImport = dynamic(() =>
  import("@/components/marketing/knowledge-import").then((m) => m.KnowledgeImport),
);
const WeeklyPlanDemo = dynamic(() =>
  import("@/components/marketing/weekly-plan-demo").then((m) => m.WeeklyPlanDemo),
);
const TodayDemo = dynamic(() =>
  import("@/components/marketing/today-demo").then((m) => m.TodayDemo),
);
const ClientIntelligence = dynamic(() =>
  import("@/components/marketing/client-intelligence").then((m) => m.ClientIntelligence),
);
const DayCloseDemo = dynamic(() =>
  import("@/components/marketing/day-close-demo").then((m) => m.DayCloseDemo),
);
const AdminOverviewDemo = dynamic(() =>
  import("@/components/marketing/admin-overview-demo").then((m) => m.AdminOverviewDemo),
);
const Differentiation = dynamic(() =>
  import("@/components/marketing/differentiation").then((m) => m.Differentiation),
);

export const metadata: Metadata = {
  title: "Stop chasing your team for updates",
  description:
    "Kept connects project knowledge, weekly work, client commitments, and daily execution — so software teams always know what actually happened, without asking.",
  alternates: { canonical: "/" },
  openGraph: {
    title: "Kept — Stop chasing your team for updates",
    description:
      "The execution OS for software teams. Know what everyone owns, see what changed, keep what you promised the client.",
    url: "/",
    siteName: "Kept",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Kept — Stop chasing your team for updates",
    description:
      "The execution OS for software teams. Know what everyone owns, see what changed, keep what you promised the client.",
  },
};

const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "Kept",
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  description:
    "Execution OS for software teams and agencies. Connect project knowledge, weekly work, client commitments, and daily accountability in one place.",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
};

export default function LandingPage() {
  // Fully static: auth-aware CTAs ("Open Kept" for signed-in visitors)
  // resolve client-side via useAuthed(), keeping page metadata in <head>.
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
      />
      <MarketingNavbar />
      <main id="main">
        <Hero />
        <ProblemSequence />
        <KnowledgeImport />
        <WeeklyPlanDemo />
        <TodayDemo />
        <ClientIntelligence />
        <DayCloseDemo />
        <AdminOverviewDemo />
        <Differentiation />
        <Principles />
        <FinalCta />
      </main>
      <MarketingFooter />
    </>
  );
}
