"use client";

import { useEffect, useMemo, useState } from "react";
import { Zap } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";

export interface AssignTaskProject {
  id: string;
  name: string;
}

export interface AssignTaskPerson {
  id: string;
  name: string;
}

export interface AssignTaskSheetProps {
  open: boolean;
  onClose: () => void;
  projects: AssignTaskProject[];
  people: AssignTaskPerson[];
  /** Prefills (e.g. from a project cockpit or person page). */
  defaultProjectId?: string;
  defaultAssigneeId?: string;
  defaultTitle?: string;
  defaultSource?: string;
  defaultPlannedWeek?: string;
  forcePlanned?: boolean;
  /** Label for the submit button. */
  submitLabel?: string;
  onAssigned?: (taskId: string) => void;
  onError?: (message: string) => void;
  defaultPriority?: "normal" | "high" | "urgent";
  defaultDueDate?: string;
  defaultDescription?: string;
}

/**
 * Local calendar date (YYYY-MM-DD). Due dates are dates, not timestamps, so
 * they must use the user's local day — `toISOString()` would shift the date
 * for any timezone ahead of/behind UTC.
 */
function toLocalISODate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Universal quick assign: Project + Developer + Task is all an admin needs.
 * Target completion time: under 15 seconds.
 */
export function AssignTaskSheet({
  open,
  onClose,
  projects,
  people,
  defaultProjectId,
  defaultAssigneeId,
  defaultTitle,
  defaultSource,
  defaultPlannedWeek,
  forcePlanned,
  submitLabel = "Assign",
  onAssigned,
  onError,
  defaultPriority,
  defaultDueDate,
  defaultDescription,
}: AssignTaskSheetProps) {
  const { show } = useToast();
  const [projectId, setProjectId] = useState(defaultProjectId ?? "");
  const [assignedTo, setAssignedTo] = useState(defaultAssigneeId ?? "");
  const [title, setTitle] = useState(defaultTitle ?? "");
  const [description, setDescription] = useState(defaultDescription ?? "");
  const [priority, setPriority] = useState<"normal" | "high" | "urgent">(defaultPriority ?? "normal");
  const [dueDate, setDueDate] = useState(defaultDueDate ?? "");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setProjectId(defaultProjectId ?? "");
      setAssignedTo(defaultAssigneeId ?? "");
      setTitle(defaultTitle ?? "");
      setDescription(defaultDescription ?? "");
      setPriority(defaultPriority ?? "normal");
      setDueDate(defaultDueDate ?? "");
    }
  }, [open, defaultProjectId, defaultAssigneeId, defaultTitle, defaultDescription, defaultPriority, defaultDueDate]);

  const canSubmit = useMemo(
    () => Boolean(projectId && assignedTo && title.trim().length > 2),
    [projectId, assignedTo, title],
  );

  function computeDueDate(value: string): string | null {
    const today = new Date();
    switch (value) {
      case "today":
        return toLocalISODate(today);
      case "tomorrow":
        today.setDate(today.getDate() + 1);
        return toLocalISODate(today);
      case "this_week": {
        const friday = new Date(today);
        friday.setDate(friday.getDate() + (5 - friday.getDay()));
        // If the week's Friday already passed, fall back to today.
        if (friday.getTime() < today.getTime()) {
          return toLocalISODate(today);
        }
        return toLocalISODate(friday);
      }
      default:
        return null;
    }
  }

  async function handleSubmit() {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          assignedTo,
          title: title.trim(),
          context: description.trim() || null,
          source: defaultSource ?? "manual",
          plannedWeek: defaultPlannedWeek ?? null,
          forcePlanned: forcePlanned ?? false,
          priority,
          dueDate: computeDueDate(dueDate),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const message = data.error ?? "Could not assign task";
        show(message, "danger");
        onError?.(message);
        return;
      }
      show("Task assigned");
      onAssigned?.(data.task.id);
      onClose();
    } catch {
      const message = "Could not assign task. Please try again.";
      show(message, "danger");
      onError?.(message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Assign work"
      description="Project, developer, and task. That's all you need."
      footer={
        <div className="flex gap-2">
          <Button onClick={handleSubmit} disabled={!canSubmit} loading={submitting} icon={<Zap className="h-3.5 w-3.5" />} className="flex-1">
            {submitLabel}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <FormField label="Project" htmlFor="task-project">
          <Select
            id="task-project"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">Choose project…</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Assign to" htmlFor="task-assignee">
          <Select
            id="task-assignee"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
          >
            <option value="">Choose developer…</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Task" htmlFor="task-title">
          <Input
            id="task-title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Complete authentication module"
            autoFocus
          />
        </FormField>

        <FormField label="Description" htmlFor="task-description" optional>
          <Input
            id="task-description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Instructions or details for this task"
          />
        </FormField>

        <FormField label="Priority" htmlFor="task-priority">
          <Select
            id="task-priority"
            value={priority}
            onChange={(e) => setPriority(e.target.value as "normal" | "high" | "urgent")}
          >
            <option value="normal">Normal</option>
            <option value="high">High</option>
            <option value="urgent">Urgent</option>
          </Select>
        </FormField>

        <FormField label="Due date" htmlFor="task-due-date">
          <Select
            id="task-due-date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
          >
            <option value="">No due date</option>
            <option value="today">Today — complete this task</option>
            <option value="tomorrow">Tomorrow</option>
            <option value="this_week">This week</option>
          </Select>
        </FormField>
      </div>
    </Sheet>
  );
}
