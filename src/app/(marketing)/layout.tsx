import type { ReactNode } from "react";
import { JetBrains_Mono } from "next/font/google";
import { SmoothScroll } from "@/components/marketing/smooth-scroll";

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
  weight: ["400", "500", "600"],
});

export default function MarketingLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${jetbrainsMono.variable} marketing-theme min-h-screen bg-canvas font-sans text-text antialiased`}
    >
      {/* If JS never runs, reveal-animated content must stay visible. */}
      <noscript>
        <style>{`[data-reveal]{opacity:1 !important;transform:none !important;clip-path:none !important}`}</style>
      </noscript>
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <SmoothScroll>{children}</SmoothScroll>
    </div>
  );
}
