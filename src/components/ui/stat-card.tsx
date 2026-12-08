import { cn } from "@/lib/utils";

interface StatCardProps {
  value: number | string;
  label: string;
  hint?: string;
  tone?: "success" | "warning" | "danger" | "neutral";
}

const VALUE: Record<NonNullable<StatCardProps["tone"]>, string> = {
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  neutral: "text-text",
};

export function StatCard({ value, label, hint, tone = "neutral" }: StatCardProps) {
  return (
    <div className="rounded-xl border border-border-subtle bg-surface px-5 py-5 shadow-card">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-text-faint">{label}</p>
      <p className={cn("mt-3 text-3xl font-semibold tracking-tight", VALUE[tone])}>{value}</p>
      {hint && <p className="mt-1.5 text-sm text-text-muted">{hint}</p>}
    </div>
  );
}
