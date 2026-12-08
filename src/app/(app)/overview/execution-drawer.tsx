"use client";

import { useState, useEffect, useCallback } from "react";
import { useLiveRefresh } from "@/lib/hooks/use-live-refresh";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import type { TimelineEvent } from "@/domain/execution/execution-snapshot";

import {
  Clock, Eye, GitBranch, Minus, Play,
  Send, Shield, XCircle, CheckCircle2, MessageSquare,
} from "lucide-react";

interface ExecutionDrawerProps {
  taskId: string;
  onClose: () => void;
  onRefresh: () => void;
}

interface TaskDetailData {
  timeline: TimelineEvent[];
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
}

export function ExecutionDrawer({ taskId, onClose }: ExecutionDrawerProps) {
  const [data, setData] = useState<TaskDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const timelineRes = await fetch(`/api/tasks/${taskId}/timeline`);
      if (!timelineRes.ok) throw new Error("Failed to load timeline");
      const timelineData = await timelineRes.json();
      setData({
        timeline: timelineData.timeline ?? [],
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Refresh timeline when page regains focus
  useLiveRefresh(() => {
    loadData();
  }, { intervalMs: 0 });

  const timelineIcon = (eventType: string) => {
    switch (eventType) {
      case "TASK_ASSIGNED": return <Send className="h-3.5 w-3.5 text-text-muted" />;
      case "TASK_VIEWED": return <Eye className="h-3.5 w-3.5 text-text-muted" />;
      case "TASK_ACKNOWLEDGED": return <CheckCircle2 className="h-3.5 w-3.5 text-text-muted" />;
      case "TASK_STARTED": return <Play className="h-3.5 w-3.5 text-info" />;
      case "TASK_SUBMITTED": return <Send className="h-3.5 w-3.5 text-primary" />;
      case "TASK_UPDATE_CREATED": return <MessageSquare className="h-3.5 w-3.5 text-info" />;
      case "TASK_COMPLETED": return <CheckCircle2 className="h-3.5 w-3.5 text-success" />;
      case "BLOCKER_REPORTED": return <Minus className="h-3.5 w-3.5 text-danger" />;
      case "BLOCKER_RESOLVED": return <CheckCircle2 className="h-3.5 w-3.5 text-success" />;
      case "QA_ASSIGNED": return <Shield className="h-3.5 w-3.5 text-primary" />;
      case "QA_STARTED": return <Shield className="h-3.5 w-3.5 text-info" />;
      case "QA_CHANGES_REQUESTED": return <XCircle className="h-3.5 w-3.5 text-danger" />;
      case "QA_PASSED": return <CheckCircle2 className="h-3.5 w-3.5 text-success" />;
      case "QA_RESUBMITTED": return <Send className="h-3.5 w-3.5 text-primary" />;
      case "GITHUB_PR_MERGED":
      case "GITHUB_PR_OPENED":
      case "GITHUB_COMMITS_PUSHED": return <GitBranch className="h-3.5 w-3.5 text-text-muted" />;
      default: return <Clock className="h-3.5 w-3.5 text-text-muted" />;
    }
  };

  return (
    <Sheet open={true} onClose={onClose} title="Task Execution" description="">
      {loading && (
        <div className="flex items-center justify-center py-12">
          <p className="text-sm text-text-muted">Loading...</p>
        </div>
      )}

      {error && (
        <div className="flex flex-col items-center gap-3 py-12">
          <p className="text-sm text-danger">{error}</p>
          <Button variant="secondary" size="sm" onClick={loadData}>Retry</Button>
        </div>
      )}

      {!loading && !error && data && (
        <div className="space-y-5">
          {/* Timeline */}
          <div>
            <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-text-faint">
              Execution Timeline
            </h3>
            <div className="relative space-y-0">
              {data.timeline.length === 0 ? (
                <p className="py-4 text-sm text-text-muted">No activity recorded yet.</p>
              ) : (
                data.timeline.map((event, i) => (
                  <div key={event.id} className="relative flex gap-3 pb-4">
                    {i < data.timeline.length - 1 && (
                      <div className="absolute left-[7px] top-5 h-full w-px bg-border-subtle" />
                    )}
                    <div className="relative z-10 mt-0.5 flex h-4 w-4 flex-shrink-0 items-center justify-center rounded-full bg-surface-muted">
                      {timelineIcon(event.eventType)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] text-text">{event.label}</p>
                      <p className="text-xs text-text-faint">
                        {event.actorName && `${event.actorName} · `}
                        {formatDate(event.occurredAt)}
                      </p>
                      {(typeof event.payload?.note === "string") && (
                        <p className="mt-1 text-xs italic text-text-muted">
                          {`"${event.payload!.note}"`}
                        </p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </Sheet>
  );
}
