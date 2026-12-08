"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Copy,
  Plus,
  Rocket,
  Sparkles,
  X,
} from "lucide-react";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PageContainer } from "@/components/ui/page-container";
import { AssignTaskSheet } from "@/components/task/assign-task-sheet";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface BoardTask {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  status: string;
  priority: string;
  dueDate: string | null;
  source: string | null;
}

interface BoardPerson {
  personId: string;
  personName: string;
  role: string;
  tasks: BoardTask[];
}

interface WeeklyPlanClientProps {
  weekStart: string;
  currentWeek: string;
  prevWeek: string;
  nextWeek: string;
  weekLabel: string;
  isCurrentWeek: boolean;
  workDate: string;
  planStatus: "draft" | "published" | null;
  isTeamLeadScoped?: boolean;
  people: Array<{ id: string; name: string; role: string }>;
  projects: Array<{ id: string; name: string }>;
  board: BoardPerson[];
}

export function WeeklyPlanClient({
  weekStart,
  currentWeek,
  prevWeek,
  nextWeek,
  weekLabel,
  isCurrentWeek,
  workDate,
  planStatus,
  isTeamLeadScoped,
  people,
  projects,
  board,
}: WeeklyPlanClientProps) {
  const router = useRouter();
  const { show } = useToast();
  const [assignFor, setAssignFor] = useState<string | null>(null);
  const [assignTitle, setAssignTitle] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [suggestionsFor, setSuggestionsFor] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<Array<{ title: string; reason: string; projectId?: string }>>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);

  const developers = useMemo(() => people.filter((p) => p.role !== "bd"), [people]);
  const isPast = weekStart < currentWeek;
  const totalTasks = board.reduce((sum, p) => sum + p.tasks.length, 0);

  function navigateWeek(week: string) {
    router.push(`/weekly-plan?week=${week}`);
  }

  async function handlePublish() {
    setBusy("publish");
    try {
      const res = await fetch("/api/weekly-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "publish", weekStart }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.error ?? "Could not publish week", "danger");
        return;
      }
      show(`Week published. ${data.activated ?? 0} task(s) are now live for the team.`);
      router.refresh();
    } catch {
      show("Could not publish week", "danger");
    } finally {
      setBusy(null);
    }
  }

  async function handleDuplicateLastWeek() {
    setBusy("duplicate");
    try {
      const res = await fetch("/api/weekly-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "duplicate_last_week", weekStart }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.error ?? "Could not copy last week", "danger");
        return;
      }
      show(`Copied ${data.created ?? 0} unfinished/recurring task(s) from last week as drafts.`);
      router.refresh();
    } catch {
      show("Could not copy last week", "danger");
    } finally {
      setBusy(null);
    }
  }

  async function loadSuggestions(personId: string) {
    setSuggestionsFor(personId);
    setLoadingSuggestions(true);
    setSuggestions([]);
    try {
      // Suggest across the person's projects
      const personProjects = board.find((p) => p.personId === personId)?.tasks
        .map((t) => t.projectId) ?? [];
      const targetProjects = personProjects.length > 0
        ? personProjects
        : projects.slice(0, 1).map((p) => p.id);

      const all: Array<{ title: string; reason: string; projectId?: string }> = [];
      for (const projectId of Array.from(new Set(targetProjects)).slice(0, 3)) {
        const res = await fetch("/api/task-suggestions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ projectId, source: "weekly_plan" }),
        });
        if (!res.ok) continue;
        const data = await res.json();
        all.push(...(data.suggestions ?? []).map((s: { title: string; reason: string }) => ({ ...s, projectId })));
      }
      setSuggestions(all.slice(0, 6));
    } catch {
      show("Could not load suggestions", "danger");
    } finally {
      setLoadingSuggestions(false);
    }
  }

  return (
    <PageContainer>
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-subtle">
              <CalendarDays className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-text md:text-3xl">Weekly Plan</h1>
              <p className="text-[14px] text-text-muted">
                {weekLabel}
                {isTeamLeadScoped && <span className="ml-2 text-primary">· Your team</span>}
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-border">
            <button onClick={() => navigateWeek(prevWeek)} aria-label="Previous week" className="px-2.5 py-2 text-text-muted hover:bg-surface-muted">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button onClick={() => navigateWeek(currentWeek)} className="px-3 py-2 text-[12.5px] font-medium text-text-secondary hover:bg-surface-muted">
              This week
            </button>
            <button onClick={() => navigateWeek(nextWeek)} aria-label="Next week" className="px-2.5 py-2 text-text-muted hover:bg-surface-muted">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <Button variant="secondary" size="sm" icon={<Copy className="h-3.5 w-3.5" />} onClick={handleDuplicateLastWeek} loading={busy === "duplicate"}>
            Copy last week
          </Button>
          {planStatus !== "published" && !isPast && (
            <Button icon={<Rocket className="h-3.5 w-3.5" />} onClick={handlePublish} loading={busy === "publish"}>
              Publish Week
            </Button>
          )}
          {planStatus === "published" && (
            <Badge tone="success">Published</Badge>
          )}
          {planStatus === "draft" && (
            <Badge tone="warning">Draft</Badge>
          )}
        </div>
      </div>

      {totalTasks === 0 && (
        <Card className="mb-8 p-6">
          <p className="text-[15px] font-medium text-text">Nothing planned for this week yet</p>
          <p className="mt-1.5 text-sm leading-relaxed text-text-muted">
            Add tasks under each person, or copy unfinished work from last week. Publish when you&apos;re ready — tasks appear on your team&apos;s Today screens immediately.
          </p>
        </Card>
      )}

      <div className="space-y-6">
        {developers.map((person) => {
          const personBoard = board.find((b) => b.personId === person.id);
          const tasks = personBoard?.tasks ?? [];
          return (
            <Card key={person.id} className="p-6">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div>
                    <p className="text-[15px] font-semibold text-text">{person.name}</p>
                    <p className="text-[12px] text-text-muted">
                      {tasks.length} {tasks.length === 1 ? "task" : "tasks"}
                      {isCurrentWeek && tasks.length > 0 && ` · week of ${weekLabel}`}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<Sparkles className="h-3.5 w-3.5" />}
                    onClick={() => loadSuggestions(person.id)}
                  >
                    AI suggest
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => setAssignFor(person.id)}
                  >
                    Add task
                  </Button>
                </div>
              </div>

              {suggestionsFor === person.id && (
                <div className="mt-4 rounded-xl border border-primary/20 bg-primary-subtle/40 p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-[12.5px] font-semibold text-primary">AI suggestions</p>
                    <button onClick={() => setSuggestionsFor(null)} aria-label="Close suggestions" className="text-text-faint hover:text-text">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {loadingSuggestions ? (
                    <p className="mt-2 text-[13px] text-text-muted">Thinking…</p>
                  ) : suggestions.length === 0 ? (
                    <p className="mt-2 text-[13px] text-text-muted">No suggestions right now.</p>
                  ) : (
                    <div className="mt-2 space-y-2">
                      {suggestions.map((s, i) => (
                        <div key={i} className="flex items-start justify-between gap-3 rounded-lg bg-surface px-3 py-2.5">
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-medium text-text">{s.title}</p>
                            <p className="mt-0.5 text-[11.5px] text-text-muted">{s.reason}</p>
                          </div>
                           <Button
                             size="sm"
                             onClick={() => { setAssignFor(person.id); setAssignTitle(s.title); }}
                             className="flex-shrink-0"
                           >
                             Add
                           </Button>
                        </div>
                      ))}
                      <p className="text-[11px] text-text-faint">AI suggests. You decide.</p>
                    </div>
                  )}
                </div>
              )}

              {tasks.length > 0 ? (
                <div className="mt-4 divide-y divide-border-subtle">
                  {tasks.map((task) => (
                    <div key={task.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-text-faint">
                          {task.projectName}
                        </p>
                        <p className="mt-0.5 truncate text-[14px] font-medium text-text">{task.title}</p>
                      </div>
                      <div className="flex flex-shrink-0 items-center gap-2">
                        {task.dueDate && (
                          <span className="text-[11.5px] text-text-muted">
                            {new Date(`${task.dueDate}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" })}
                          </span>
                        )}
                        <StatusBadge status={task.status} />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-[13px] text-text-faint">No tasks yet.</p>
              )}
            </Card>
          );
        })}
      </div>

      <div className="mt-8 flex items-center gap-3">
        <Button icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setAssignFor("unassigned")}>
          Assign work
        </Button>
        <span className={cn("text-[12.5px] text-text-muted", isPast && "hidden")}>
          {planStatus === "published"
            ? "Published tasks are live on the team's Today screens."
            : `Draft tasks stay quiet until you publish. Today is ${new Date(`${workDate}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}.`}
        </span>
      </div>

      <AssignTaskSheet
         open={assignFor !== null}
         onClose={() => { setAssignFor(null); setAssignTitle(null); }}
         projects={projects}
         people={people.map((p) => ({ id: p.id, name: p.name }))}
         defaultAssigneeId={assignFor && assignFor !== "unassigned" ? assignFor : undefined}
         defaultPlannedWeek={weekStart}
         defaultSource="weekly_plan"
         defaultTitle={assignTitle ?? undefined}
         forcePlanned={planStatus !== "published"}
         onAssigned={() => router.refresh()}
       />
    </PageContainer>
  );
}
