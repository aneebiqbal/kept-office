"use client";

import { CheckCircle2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface DayCloseBarProps {
  totalActive: number;
  updatedCount: number;
  missingTitles: string[];
  isClosing: boolean;
  closed: boolean;
  blockedCount: number;
  openCommitmentCount: number;
  onCloseDay: () => void;
}

export function DayCloseBar({
  totalActive,
  updatedCount,
  missingTitles,
  isClosing,
  closed,
  blockedCount,
  openCommitmentCount,
  onCloseDay,
}: DayCloseBarProps) {
  if (closed) {
    return (
      <div className="rounded-xl border border-success/20 bg-success-bg px-6 py-5 animate-slide-up">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-success/10">
            <CheckCircle2 className="h-5 w-5 text-success" />
          </div>
          <div>
            <p className="text-[14px] font-semibold text-text">Day closed</p>
            <p className="text-[12.5px] text-text-muted">
              {totalActive} {totalActive === 1 ? "task" : "tasks"} accounted for
              {blockedCount > 0 && ` · ${blockedCount} blocked`}
              {openCommitmentCount > 0 && ` · ${openCommitmentCount} open commitment${openCommitmentCount === 1 ? "" : "s"}`}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const allClear = missingTitles.length === 0;
  const progress = totalActive > 0 ? updatedCount / totalActive : 0;

  return (
    <div
      className={cn(
        "rounded-xl border px-6 py-5 transition-all duration-200",
        allClear ? "border-success/20 bg-success-bg/50" : "border-border bg-surface",
      )}
    >
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-muted">
              <ShieldCheck className={cn("h-4 w-4", allClear ? "text-success" : "text-text-muted")} />
            </div>
            <div>
              <p className="text-[13px] font-medium text-text">
                {updatedCount} of {totalActive} cleared
              </p>
              {allClear ? (
                <p className="mt-0.5 text-[12px] text-success">
                  All tasks are accounted for. You&apos;re ready to close.
                </p>
              ) : (
                <p className="mt-0.5 truncate text-[12px] text-text-muted">
                  {missingTitles.length === 1
                    ? `${missingTitles[0]} needs an update`
                    : `${missingTitles.length} tasks still need updates`}
                </p>
              )}
            </div>
          </div>
        </div>
        <Button
          onClick={onCloseDay}
          disabled={!allClear || isClosing}
          loading={isClosing}
          icon={allClear ? <CheckCircle2 className="h-3.5 w-3.5" /> : undefined}
        >
          Close Day
        </Button>
      </div>

      {!allClear && totalActive > 0 && (
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-muted">
          <div
            className="h-full rounded-full bg-primary transition-all duration-500"
            style={{ width: `${progress * 100}%` }}
          />
        </div>
      )}
    </div>
  );
}
