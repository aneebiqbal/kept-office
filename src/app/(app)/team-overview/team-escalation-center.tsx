"use client";

import { useState, useEffect } from "react";
import { AlertCircle, AlertTriangle, Flame, Clock } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import Link from "next/link";
import type { EscalationLevel } from "@/application/execution-access-policy";

interface EscalationItem {
  taskId: string;
  taskTitle: string;
  priority: string;
  projectName: string;
  assigneeName: string;
  assigneeId: string;
  level: EscalationLevel;
  reason: string;
  detail: string;
  dueAt: string | null;
  lastUpdateAt: string | null;
  history: Array<{ level: string; previousLevel: string | null; reason: string; at: Date }>;
}

interface TeamEscalationCenterProps {
  orgId: string;
}

const LEVEL_FILTERS = ["all", "CRITICAL", "URGENT", "ATTENTION", "REMINDER"] as const;
type LevelFilter = typeof LEVEL_FILTERS[number];

function levelConfig(level: EscalationLevel) {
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

export function TeamEscalationCenter({ orgId }: TeamEscalationCenterProps) {
  const [escalations, setEscalations] = useState<EscalationItem[]>([]);
  const [filter, setFilter] = useState<LevelFilter>("all");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/execution/escalations")
      .then((r) => r.json())
      .then((data) => {
        setEscalations(data.escalations ?? []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [orgId]);

  const filtered = filter === "all"
    ? escalations
    : escalations.filter((e) => e.level === filter);

  const criticalCount = escalations.filter((e) => e.level === "CRITICAL").length;
  const urgentCount = escalations.filter((e) => e.level === "URGENT").length;
  const attentionCount = escalations.filter((e) => e.level === "ATTENTION").length;

  if (loading) {
    return <p className="text-sm text-text-muted">Loading escalations...</p>;
  }

  return (
    <div className="space-y-4">
      {/* Summary */}
      <div className="grid grid-cols-3 gap-3">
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
          <p className="text-sm text-text-muted">No escalations in this category. Everything is moving.</p>
        </Card>
      ) : (
        <div className="space-y-2">
          {filtered.map((item) => {
            const config = levelConfig(item.level);
            return (
              <Card key={item.taskId} className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex-shrink-0 mt-0.5">{config.icon}</div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Badge tone={config.tone}>{config.label}</Badge>
                        <span className="text-sm font-medium text-text truncate">{item.taskTitle}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-text-muted">
                        {item.assigneeName} · {item.projectName}
                      </p>
                      <p className="mt-1 text-xs text-text-faint">{item.detail}</p>

                      {/* Transition history */}
                      {item.history.length > 0 && (
                        <div className="mt-2 flex items-center gap-1 text-xs text-text-faint">
                          <span>Trend:</span>
                          {item.history.slice(0, 3).map((h, i) => (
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
                    <Link href={`/tasks/${item.taskId}`}>
                      <Button variant="ghost" size="sm">Open</Button>
                    </Link>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => requestUpdate(item.taskId)}
                    >
                      Request Update
                    </Button>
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

function requestUpdate(taskId: string) {
  fetch(`/api/tasks/${taskId}/escalate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      level: "ATTENTION",
      reason: "MANUAL",
      notifyAssignee: true,
      notifyLead: false,
    }),
  }).catch(() => {});
}
