import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type PageWidth = "full" | "wide" | "form";

interface PageContainerProps {
  children: ReactNode;
  width?: PageWidth;
  className?: string;
}

const WIDTH: Record<PageWidth, string> = {
  full: "max-w-[1440px]",
  wide: "max-w-[1200px]",
  form: "max-w-3xl",
};

export function PageContainer({ children, width = "full", className }: PageContainerProps) {
  return (
    <div className={cn("mx-auto w-full px-6 py-8 md:px-10 md:py-10 lg:px-12 lg:py-12", WIDTH[width], className)}>
      {children}
    </div>
  );
}

export function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-4 flex items-end justify-between gap-4">
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-text-faint">{title}</h2>
        {description && <p className="mt-1 text-sm text-text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
