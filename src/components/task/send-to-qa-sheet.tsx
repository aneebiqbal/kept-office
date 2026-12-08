"use client";

import { useEffect, useState } from "react";
import { Shield } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea, Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

interface Person {
  id: string;
  name: string;
  role?: string;
}

interface Project {
  id: string;
  name: string;
}

interface SendToQASheetProps {
  open: boolean;
  onClose: () => void;
  taskId: string;
  taskTitle: string;
  projectName: string;
  projectId: string;
  projects?: Project[];
  qaPeople: Person[];
  onSent?: () => void;
}

export function SendToQASheet({
  open,
  onClose,
  taskId,
  taskTitle,
  projectName,
  projectId,
  qaPeople,
  onSent,
}: SendToQASheetProps) {
  const { show } = useToast();
  const [assignedTo, setAssignedTo] = useState("");
  const [message, setMessage] = useState("");
  const [deadlineDate, setDeadlineDate] = useState("");
  const [deadlineTime, setDeadlineTime] = useState("16:00");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setAssignedTo("");
      setMessage("");
      setDeadlineDate("");
      setDeadlineTime("16:00");
      setError(null);
    }
  }, [open]);

  const canSubmit = assignedTo.trim() && message.trim() && deadlineDate;

  async function handleSubmit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const deadline = new Date(`${deadlineDate}T${deadlineTime}:00`);
      const res = await fetch("/api/qa-tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          sourceTaskId: taskId,
          assignedTo,
          message: message.trim(),
          deadlineAt: deadline.toISOString(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Could not send to QA");
        return;
      }
      show("Sent to QA");
      onSent?.();
      onClose();
    } catch {
      setError("Could not send to QA. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Send to QA"
      description={`${taskTitle} · ${projectName}`}
      footer={
        <div className="flex gap-2">
          <Button onClick={handleSubmit} disabled={!canSubmit || submitting} loading={submitting} icon={<Shield className="h-3.5 w-3.5" />} className="flex-1">
            Assign QA
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <FormField label="QA Assignee" htmlFor="qa-assignee">
          <Select
            id="qa-assignee"
            value={assignedTo}
            onChange={(e) => setAssignedTo(e.target.value)}
          >
            <option value="">Select QA person...</option>
            {qaPeople.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.role})
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Message for QA" htmlFor="qa-message">
          <Textarea
            id="qa-message"
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Describe what to test, expected behavior, environment, etc."
          />
        </FormField>

        <div className="grid grid-cols-2 gap-3">
          <FormField label="Deadline date" htmlFor="qa-deadline-date">
            <Input
              id="qa-deadline-date"
              type="date"
              value={deadlineDate}
              onChange={(e) => setDeadlineDate(e.target.value)}
            />
          </FormField>
          <FormField label="Deadline time" htmlFor="qa-deadline-time">
            <Input
              id="qa-deadline-time"
              type="time"
              value={deadlineTime}
              onChange={(e) => setDeadlineTime(e.target.value)}
            />
          </FormField>
        </div>

        {error && <p className="text-xs text-danger">{error}</p>}
      </div>
    </Sheet>
  );
}
