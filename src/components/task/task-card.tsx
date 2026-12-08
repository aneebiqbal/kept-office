"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { AlertCircle, Calendar, Clock, MoreHorizontal, ArrowRightLeft, CheckCircle2, XCircle } from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

export interface TaskCardData {
  id: string;
  projectId: string;
  title: string;
  priority: string;
  status: string;
  projectName: string;
  assigneeName?: string;
  hasUpdateToday: boolean;
  lastUpdateNote: string | null;
  lastUpdateChoice: string | null;
  dueDate: string | null;
  openBlocker: string | null;
  source?: string | null;
  checklistTotal?: number;
  checklistDone?: number;
}

interface TaskCardProps {
  task: TaskCardData;
  onUpdate?: () => void;
  onEditUpdate?: () => void;
  onOpen?: () => void;
  /** Admin actions: reassign, complete, cancel */
  onReassign?: (task: TaskCardData) => void;
  onComplete?: (task: TaskCardData) => void;
  onCancel?: (task: TaskCardData) => void;
  compact?: boolean;
  showProject?: boolean;
}

function dueLabel(dueDate: string | null): string | null {
  if (!dueDate) return null;
  const today = new Date();
  const due = new Date(`${dueDate}T00:00:00Z`);
  const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays === 0) return "Due today";
  if (diffDays === 1) return "Due tomorrow";
  if (diffDays > 1 && diffDays < 7) return `Due ${new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(due)}`;
  if (diffDays < 0) return `Overdue ${Math.abs(diffDays)}d`;
  return `Due ${new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(due)}`;
}

export function TaskCard({
  task: t,
  onUpdate,
  onEditUpdate,
  onOpen,
  onReassign,
  onComplete,
  onCancel,
  compact,
  showProject = true,
}: TaskCardProps) {
  const { show } = useToast();
  const [menuOpen, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const needsUpdate = !t.hasUpdateToday && (t.status === "active" || t.status === "blocked");
  const hasAdminActions = Boolean(onReassign || onComplete || onCancel);
  const due = dueLabel(t.dueDate);
  const isOverdue = due?.startsWith("Overdue");

  // Close menu on Escape or outside click
  useEffect(() => {
    if (!menuOpen) return;
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMenuOpen(false);
    }
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    }
    document.addEventListener("keydown", handleKey);
    document.addEventListener("mousedown", handleClick);
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.removeEventListener("mousedown", handleClick);
    };
  }, [menuOpen]);

  async function handleComplete() {
    setMenuOpen(false);
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${t.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "complete" }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.error ?? "Could not complete task", "danger");
        return;
      }
      show("Task completed");
      onComplete?.(t);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    setMenuOpen(false);
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${t.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.error ?? "Could not cancel task", "danger");
        return;
      }
      show("Task cancelled");
      onCancel?.(t);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      interactive={!!onOpen}
      className={cn(
        "group relative min-w-0 p-5 transition-all duration-200",
        needsUpdate && onUpdate && "hover:border-border-strong",
        busy && "opacity-60",
      )}
    >
      <div onClick={onOpen} className="cursor-pointer">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            {showProject && (
              <p className="break-words text-[11px] font-medium uppercase tracking-wider text-text-faint">
                {t.projectName}
              </p>
            )}
            <div className="mt-1 flex min-w-0 flex-wrap items-center gap-2">
              <h3 className="min-w-0 break-words text-[15px] font-semibold leading-snug text-text">{t.title}</h3>
              {t.priority === "urgent" && <Badge tone="danger">Urgent</Badge>}
              {t.priority === "high" && <Badge tone="warning">High</Badge>}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <StatusBadge status={needsUpdate ? "needs_update" : t.status} />
             {hasAdminActions && (
               <button
                 onClick={(e) => {
                   e.stopPropagation();
                   setMenuOpen((v) => !v);
                 }}
                 aria-label="Task actions"
                 aria-haspopup="menu"
                 aria-expanded={menuOpen}
                 className="rounded-md p-1 text-text-faint hover:bg-surface-muted hover:text-text"
               >
                 <MoreHorizontal className="h-4 w-4" />
               </button>
             )}
          </div>
        </div>

        {!compact && t.lastUpdateNote && (
          <p className="mt-2 break-words text-[13px] leading-relaxed text-text-muted">
            &ldquo;{t.lastUpdateNote}&rdquo;
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
          {due && (
            <span className={cn("inline-flex items-center gap-1.5 text-[12px]", isOverdue ? "font-medium text-danger" : "text-text-muted")}>
              <Calendar className="h-3.5 w-3.5" />
              {due}
            </span>
          )}
          {t.assigneeName && (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-text-muted">
              <ArrowRightLeft className="h-3.5 w-3.5" />
              {t.assigneeName}
            </span>
          )}
          {typeof t.checklistTotal === "number" && t.checklistTotal > 0 && (
            <span className="inline-flex items-center gap-1.5 text-[12px] text-text-muted">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {t.checklistDone ?? 0}/{t.checklistTotal}
            </span>
          )}
          {t.source === "client_message" && (
            <Badge tone="info">From client message</Badge>
          )}
          {t.source === "import" && (
            <Badge tone="neutral">Imported</Badge>
          )}
        </div>

        {!compact && t.openBlocker && (
          <div className="mt-3 flex items-start gap-2 rounded-lg bg-warning-bg px-2.5 py-2 text-[12.5px] text-warning">
            <AlertCircle className="mt-[1px] h-3.5 w-3.5 flex-shrink-0" />
            <span className="min-w-0 break-words leading-snug">{t.openBlocker}</span>
          </div>
        )}
      </div>

      {menuOpen && hasAdminActions && (
         <div ref={menuRef} role="menu" className="absolute right-3 top-11 z-10 w-44 rounded-lg border border-border bg-surface py-1 shadow-modal animate-slide-up">
          {onReassign && (
             <button
               role="menuitem"
               onClick={(e) => {
                 e.stopPropagation();
                 setMenuOpen(false);
                 onReassign(t);
               }}
               className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-text hover:bg-surface-muted"
             >
               <ArrowRightLeft className="h-3.5 w-3.5 text-text-muted" />
               Reassign
             </button>
           )}
           {onComplete && t.status !== "completed" && (
             <button
               role="menuitem"
               onClick={(e) => {
                 e.stopPropagation();
                 void handleComplete();
               }}
               className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-text hover:bg-surface-muted"
             >
               <CheckCircle2 className="h-3.5 w-3.5 text-success" />
               Mark completed
             </button>
           )}
           {onCancel && t.status !== "cancelled" && t.status !== "completed" && (
             <button
               role="menuitem"
               onClick={(e) => {
                 e.stopPropagation();
                 void handleCancel();
               }}
               className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-danger hover:bg-surface-muted"
             >
               <XCircle className="h-3.5 w-3.5" />
               Cancel task
             </button>
           )}
           {onOpen && (
             <Link
               href={`/tasks/${t.id}`}
               role="menuitem"
               onClick={() => setMenuOpen(false)}
               className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] text-text hover:bg-surface-muted"
             >
               <Clock className="h-3.5 w-3.5 text-text-muted" />
               Task details
             </Link>
           )}
        </div>
      )}

      {onUpdate && needsUpdate && (
        <div className="mt-3.5">
          <Button variant="secondary" size="sm" onClick={onUpdate} className="w-full">
            Update
          </Button>
        </div>
      )}

      {onEditUpdate && !needsUpdate && t.hasUpdateToday && (
        <div className="mt-3.5">
          <Button variant="ghost" size="sm" onClick={onEditUpdate} className="w-full text-text-muted">
            Edit today&apos;s update
          </Button>
        </div>
      )}
    </Card>
  );
}
