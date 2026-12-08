import { AlertTriangle, AlertCircle, Info, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

type AlertTone = "info" | "warning" | "danger" | "success";

interface AlertProps {
  tone?: AlertTone;
  title: string;
  children?: React.ReactNode;
  className?: string;
}

const TONE_CONFIG: Record<AlertTone, { icon: typeof Info; classes: string; iconClasses: string }> = {
  info: { icon: Info, classes: "border-info/20 bg-info-bg", iconClasses: "text-info" },
  warning: { icon: AlertTriangle, classes: "border-warning/20 bg-warning-bg", iconClasses: "text-warning" },
  danger: { icon: AlertCircle, classes: "border-danger/20 bg-danger-bg", iconClasses: "text-danger" },
  success: { icon: CheckCircle2, classes: "border-success/20 bg-success-bg", iconClasses: "text-success" },
};

export function Alert({ tone = "info", title, children, className }: AlertProps) {
  const { icon: Icon, classes, iconClasses } = TONE_CONFIG[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("rounded-md border p-3", classes, className)}>
      <div className="flex gap-2.5">
        <Icon className={cn("mt-0.5 h-4 w-4 flex-shrink-0", iconClasses)} aria-hidden="true" />
        <div>
          <p className="text-sm font-medium text-text">{title}</p>
          {children && <div className="mt-1 text-sm text-text-muted">{children}</div>}
        </div>
      </div>
    </div>
  );
}
