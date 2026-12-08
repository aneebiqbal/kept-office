"use client";

import { useEffect, useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";

export interface ReassignPerson {
  id: string;
  name: string;
}

interface ReassignSheetProps {
  open: boolean;
  onClose: () => void;
  taskId: string;
  taskTitle: string;
  currentAssigneeId: string;
  people: ReassignPerson[];
  onReassigned?: () => void;
}

/** Hassan → Suhaib in two clicks. Both dashboards update immediately. */
export function ReassignSheet({
  open,
  onClose,
  taskId,
  taskTitle,
  currentAssigneeId,
  people,
  onReassigned,
}: ReassignSheetProps) {
  const { show } = useToast();
  const [assignedTo, setAssignedTo] = useState(currentAssigneeId);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) setAssignedTo(currentAssigneeId);
  }, [open, currentAssigneeId]);

  async function handleSubmit() {
    if (!assignedTo || assignedTo === currentAssigneeId) {
      onClose();
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reassign", assignedTo }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.error ?? "Could not reassign task", "danger");
        return;
      }
      show("Task reassigned");
      onReassigned?.();
      onClose();
    } catch {
      show("Could not reassign task. Please try again.", "danger");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Reassign task"
      description={taskTitle}
      footer={
        <div className="flex gap-2">
          <Button onClick={handleSubmit} disabled={!assignedTo} loading={submitting} icon={<ArrowRightLeft className="h-3.5 w-3.5" />} className="flex-1">
            Reassign
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      }
    >
      <FormField label="Assign to" htmlFor="reassign-to">
        <Select id="reassign-to" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)}>
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </FormField>
    </Sheet>
  );
}
