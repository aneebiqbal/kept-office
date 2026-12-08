"use client";

import { useState, useEffect, useCallback } from "react";
import {
  AlertCircle, AlertTriangle, Flame, Clock,
  User, Building2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import { useLiveRefresh } from "@/lib/hooks/use-live-refresh";

interface EscalationItem {
  taskId: string;
  taskTitle: string;
  priority: string;
  projectName: string;
  assigneeName: string;
  assigneeId: string;
  level: string;
  reason: string;
  detail: string;
  dueAt: string | null;
  lastUpdateAt: string | null;
  history: Array<{ level: string; previousLevel: string | null; reason: string; at: Date }>;
}

interface AdminEscalationCenter {
  escalations: EscalationItem[];
}

const LEVEL_FILTERS = ["all", "CRITICAL", "URGENT", "ATTENTION", "REMINDER"] as const;
type LevelFilter = (typeof LEVEL_FILTERS)[number];

function levelConfig(level: string) {
  switch (level) {
    case "CRITICAL":
      return { icon: <Flame className="h-4 w-4 text-danger" />, tone: "danger" as const, label: "Critical" };
    case "URGENT":
      return { icon: <AlertTriangle className="h-4 w-4 text-warning" />, tone: "warning" as const, label: "Urgent" };
    case "ATTENTION":
      return { icon: <AlertCircle className="h-4 w-4 text-info" />, tone: "info" as const, label: "Attention" };
    case "REMINDER":
      return { icon: <Clock className="h-4 w-4 text-text-muted" />, tone: "neutral" as const, label: "Reminder" };
    default:
      return { icon: <Clock className="h-4 w-4 text-text-muted" />, tone: "neutral" as const, label: level };
  }
}

export function AdminEscalationCenter() {
  const [data, setData] = useState<AdminEscalationCenter | null>(null);
  const [filter, setFilter] = useState<LevelFilter>("all");
  const [loading, setLoading] = useState(true);

  const load = useCallback((showLoading = true) => {
    if (showLoading) setLoading(true);
    fetch("/api/execution/escalations")
      .then((r) => r.json())
      .then((d) => setData(d))
      .catch(() => setData({ escalations: [] }))
      .finally(() => {
        if (showLoading) setLoading(false);
      });
  }, []);

  useEffect(() => { load(); }, [load]);

  // Keep the escalation list in sync when the page regains focus. Polling
  // without the loading state so the list updates in place.
  useLiveRefresh(() => load(false), { intervalMs: 0 });

  if (loading) {
    return <p className="text-sm text-text-muted">Loading escalations...</p>;
  }

  const escalations = data?.escalations ?? [];
  const filtered = filter === "all" ? escalations : escalations.filter((e) => e.level === filter);

  const criticalCount = escalations.filter((e) => e.level === "CRITICAL").length;
  const urgentCount = escalations.filter((e) => e.level === "URGENT").length;
  const attentionCount = escalations.filter((e) => e.level === "ATTENTION").length;
  const reminderCount = escalations.filter((e) => e.level === "REMINDER").length;

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-4 gap-3">
        <div className="rounded-lg bg-danger-bg px-3 py-2">
          <p className="text-lg font-semibold text-danger">{criticalCount}</p>
          <p className="text-xs text-text-muted">Critical</p>
        </div>
        <div className="rounded-lg bg-warning-bg px-3 py-2">
          <p className="text-lg font-semibold text-warning">{urgentCount}</p>
          <p className="text-xs text-text-muted">Urgent</p>
        </div>
        <div className="rounded-lg bg-info-bg px-3 py-2">
          <p className="text-lg font-semibold text-info">{attentionCount}</p>
          <p className="text-xs text-text-muted">Attention</p>
        </div>
        <div className="rounded-lg bg-surface-muted px-3 py-2">
          <p className="text-lg font-semibold text-text-faint">{reminderCount}</p>
          <p className="text-xs text-text-muted">Reminder</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-1.5">
        {LEVEL_FILTERS.map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              filter === f ? "bg-primary text-white" : "text-text-muted hover:bg-surface-muted"
            }`}
          >
            {f === "all" ? "All" : f.charAt(0) + f.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {/* Escalation List */}
      {filtered.length === 0 ? (
        <Card className="p-5">
          <p className="text-sm text-text-muted">No escalations. Everything is on track.</p>
        </Card>
      ) : (
        <div className="space-y-2 max-h-[500px] overflow-y-auto">
          {filtered.map((item) => {
            const config = levelConfig(item.level);
            return (
              <Card key={item.taskId} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex-shrink-0 mt-0.5">{config.icon}</div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge tone={config.tone}>{config.label}</Badge>
                        <Link href={`/tasks/${item.taskId}`} className="text-sm font-medium text-text hover:underline truncate">
                          {item.taskTitle}
                        </Link>
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-text-muted">
                        <span className="flex items-center gap-1"><User className="h-3 w-3" />{item.assigneeName}</span>
                        <span className="flex items-center gap-1"><Building2 className="h-3 w-3" />{item.projectName}</span>
                      </div>
                      <p className="mt-1 text-xs text-text-faint">{item.detail}</p>

                      {/* Transition history */}
                      {item.history.length > 0 && (
                        <div className="mt-2 flex items-center gap-1 text-xs text-text-faint">
                          <span>Trend:</span>
                          {item.history.slice(-3).map((h, i) => (
                            <span key={i} className="inline-flex items-center gap-0.5">
                              {h.previousLevel && <span>{h.previousLevel.toLowerCase()} →</span>}
                              <span className="font-medium">{h.level.toLowerCase()}</span>
                              {i < Math.min(item.history.length, 3) - 1 && <span>·</span>}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        void manualEscalate(item.taskId, "URGENT", "MANUAL").then(() => load(false));
                      }}
                    >
                      Escalate
                    </Button>
                    <Link href={`/tasks/${item.taskId}`}>
                      <Button variant="secondary" size="sm">Open</Button>
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

function manualEscalate(taskId: string, level: string, reason: string): Promise<void> {
  return fetch(`/api/tasks/${taskId}/escalate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      level,
      reason,
      notifyAssignee: true,
      notifyLead: true,
    }),
  }).then(() => undefined).catch(() => undefined);
}
