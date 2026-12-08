"use client";

import { useState } from "react";
import { AlertCircle, CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

interface WorkCheckResponse {
  person: { id: string; name: string; role: string };
  hasActiveWork: boolean;
  summary: {
    activeTasks: number;
    projectAssignments: number;
    openCommitments: number;
    qaAssigned: number;
    qaPendingReview: number;
  };
  details: {
    tasks: Array<{ id: string; title: string; projectId: string }>;
    projects: Array<{ id: string; role: string; name: string }>;
    commitments: Array<{ id: string; text: string; dueAt: Date | null }>;
    qaWork: Array<{ id: string; projectId: string }>;
  };
}

export function DeactivationCheck({ personId, personName, onSuccess }: {
  personId: string;
  personName: string;
  onSuccess: () => void;
}) {
  const { show } = useToast();
  const [loading, setLoading] = useState(false);
  const [check, setCheck] = useState<WorkCheckResponse | null>(null);
  const [open, setOpen] = useState(false);
  const [deactivating, setDeactivating] = useState(false);

  async function runCheck() {
    setLoading(true);
    setOpen(true);
    try {
      const res = await fetch(`/api/people/${personId}/work-check`);
      if (!res.ok) {
        show("Failed to load work check", "danger");
        setOpen(false);
        return;
      }
      const data = await res.json();
      setCheck(data);
    } catch {
      show("Failed to load work check", "danger");
      setOpen(false);
    } finally {
      setLoading(false);
    }
  }

  async function confirmDeactivate() {
    setDeactivating(true);
    try {
      const res = await fetch(`/api/people/${personId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: false }),
      });
      if (!res.ok) {
        const data = await res.json();
        show(data.error ?? "Failed to deactivate", "danger");
        return;
      }
      show(`${personName} deactivated`);
      setOpen(false);
      onSuccess();
    } catch {
      show("Failed to deactivate", "danger");
    } finally {
      setDeactivating(false);
    }
  }

  return (
    <>
      <Button size="sm" variant="ghost" onClick={runCheck} className="text-danger hover:bg-danger-bg">
        Deactivate
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={`Deactivate ${personName}`}
        description="Review active work before deactivating."
      >
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </div>
        ) : check?.hasActiveWork ? (
          <div className="space-y-4">
            <div className="rounded-lg border border-warning/30 bg-warning-bg p-4">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 flex-shrink-0 text-warning" />
                <div>
                  <p className="text-sm font-medium text-warning">Active work detected</p>
                  <p className="mt-1 text-xs text-text-muted">
                    This person has active work that should be reassigned or resolved before deactivation.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <SummaryCard label="Active tasks" value={check.summary.activeTasks} />
              <SummaryCard label="Project assignments" value={check.summary.projectAssignments} />
              <SummaryCard label="Open commitments" value={check.summary.openCommitments} />
              <SummaryCard label="QA assigned" value={check.summary.qaAssigned} />
            </div>

            {check.details.tasks.length > 0 && (
              <div>
                <p className="text-xs font-medium text-text-faint uppercase tracking-wider">Tasks</p>
                <div className="mt-1 space-y-1">
                  {check.details.tasks.slice(0, 5).map((t) => (
                    <p key={t.id} className="text-xs text-text truncate">{t.title}</p>
                  ))}
                  {check.details.tasks.length > 5 && (
                    <p className="text-xs text-text-faint">+{check.details.tasks.length - 5} more</p>
                  )}
                </div>
              </div>
            )}

            {check.details.projects.length > 0 && (
              <div>
                <p className="text-xs font-medium text-text-faint uppercase tracking-wider">Projects</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {check.details.projects.map((p) => (
                    <Badge key={p.id} tone="neutral">{p.name}</Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="flex gap-2 pt-2">
              <Button variant="secondary" onClick={() => setOpen(false)} className="flex-1">
                Go back
              </Button>
              <Button variant="destructive" loading={deactivating} onClick={confirmDeactivate} className="flex-1">
                Deactivate anyway
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-lg border border-success/30 bg-success-bg p-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-success" />
                <div>
                  <p className="text-sm font-medium text-success">No active work</p>
                  <p className="mt-1 text-xs text-text-muted">
                    This person has no active tasks, assignments, commitments, or QA work.
                  </p>
                </div>
              </div>
            </div>
            <Button variant="destructive" loading={deactivating} onClick={confirmDeactivate} className="w-full">
              Confirm deactivation
            </Button>
          </div>
        )}
      </Sheet>
    </>
  );
}

function SummaryCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg bg-surface-muted p-3">
      <p className="text-lg font-semibold text-text">{value}</p>
      <p className="text-xs text-text-faint">{label}</p>
    </div>
  );
}
