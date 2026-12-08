"use client";

import { AlertCircle, AlertTriangle, Flame, X } from "lucide-react";
import { useState } from "react";
import Link from "next/link";
import type { EscalationLevel } from "@/application/execution-access-policy";

interface WarningTask {
  taskId: string;
  title: string;
  escalationLevel: EscalationLevel;
  detail: string;
  dueAt: string | null;
}

interface DeveloperWarningBannerProps {
  warnings: WarningTask[];
}

/**
 * Developer warning banners for escalated tasks.
 * Shows CRITICAL, URGENT, and ATTENTION tasks that need immediate action.
 * Dismissible per session but reappears on refresh.
 */
export function DeveloperWarningBanner({ warnings }: DeveloperWarningBannerProps) {
  const [dismissed, setDismissed] = useState<Set<string>>(new Set());

  const visible = warnings.filter((w) => !dismissed.has(w.taskId));

  if (visible.length === 0) return null;

  // Show highest severity first
  const sorted = [...visible].sort((a, b) => rankLevel(b.escalationLevel) - rankLevel(a.escalationLevel));

  return (
    <div className="mb-4 space-y-2">
      {sorted.map((warning) => (
        <WarningCard
          key={warning.taskId}
          warning={warning}
          onDismiss={() => setDismissed((prev) => new Set([...prev, warning.taskId]))}
        />
      ))}
    </div>
  );
}

function WarningCard({ warning, onDismiss }: { warning: WarningTask; onDismiss: () => void }) {
  const config = levelConfig(warning.escalationLevel);

  return (
    <div className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${config.bgClass} ${config.borderClass}`}>
      <div className="flex-shrink-0 mt-0.5">
        {config.icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`text-xs font-bold uppercase tracking-wider ${config.labelClass}`}>
            {config.label}
          </span>
        </div>
        <p className={`mt-0.5 break-words text-sm font-medium ${config.textClass}`}>
          {warning.title}
        </p>
        <p className={`mt-0.5 text-xs ${config.detailClass}`}>
          {warning.detail}
        </p>
        <div className="mt-2">
          <Link
            href={`/tasks/${warning.taskId}`}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${config.buttonClass}`}
          >
            {config.buttonText}
          </Link>
        </div>
      </div>
      {warning.escalationLevel !== "CRITICAL" && (
        <button
          onClick={onDismiss}
          className="flex-shrink-0 rounded-md p-1 text-text-faint hover:bg-surface-muted hover:text-text"
          aria-label="Dismiss"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

function rankLevel(level: EscalationLevel): number {
  const ranks: Record<EscalationLevel, number> = {
    CRITICAL: 4,
    URGENT: 3,
    ATTENTION: 2,
    REMINDER: 1,
    NORMAL: 0,
  };
  return ranks[level] ?? 0;
}

function levelConfig(level: EscalationLevel) {
  switch (level) {
    case "CRITICAL":
      return {
        label: "Critical",
        icon: <Flame className="h-5 w-5 text-danger" />,
        bgClass: "bg-danger-bg",
        borderClass: "border-danger/30",
        labelClass: "text-danger",
        textClass: "text-text",
        detailClass: "text-text-secondary",
        buttonClass: "bg-danger text-white hover:bg-danger/90",
        buttonText: "Open Task Now",
      };
    case "URGENT":
      return {
        label: "Urgent",
        icon: <AlertTriangle className="h-5 w-5 text-warning" />,
        bgClass: "bg-warning-bg",
        borderClass: "border-warning/30",
        labelClass: "text-warning",
        textClass: "text-text",
        detailClass: "text-text-secondary",
        buttonClass: "bg-warning text-white hover:bg-warning/90",
        buttonText: "Update Now",
      };
    case "ATTENTION":
      return {
        label: "Needs Attention",
        icon: <AlertCircle className="h-5 w-5 text-info" />,
        bgClass: "bg-info-bg",
        borderClass: "border-info/30",
        labelClass: "text-info",
        textClass: "text-text",
        detailClass: "text-text-secondary",
        buttonClass: "bg-info text-white hover:bg-info/90",
        buttonText: "Open Task",
      };
    default:
      return {
        label: "Reminder",
        icon: <AlertCircle className="h-5 w-5 text-text-muted" />,
        bgClass: "bg-surface-muted",
        borderClass: "border-border-subtle",
        labelClass: "text-text-muted",
        textClass: "text-text",
        detailClass: "text-text-muted",
        buttonClass: "bg-surface text-text border border-border hover:bg-surface-muted",
        buttonText: "View Task",
      };
  }
}
