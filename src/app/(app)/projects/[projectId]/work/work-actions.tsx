"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AssignTaskSheet } from "@/components/task/assign-task-sheet";
import { useToast } from "@/components/ui/toast";

interface WorkTabActionsProps {
  projectId: string;
  projectName: string;
  people: Array<{ id: string; name: string }>;
  importedCount: number;
}

export function WorkTabActions({ projectId, projectName, people, importedCount }: WorkTabActionsProps) {
  const router = useRouter();
  const { show } = useToast();
  const [taskOpen, setTaskOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);

  async function handleArchive() {
    setArchiving(true);
    try {
      const res = await fetch("/api/tasks/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "archive_imported", projectId }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.error ?? "Could not archive imported tasks", "danger");
        return;
      }
      show(`Archived ${data.archived} imported task${data.archived === 1 ? "" : "s"}. Knowledge is untouched.`);
      router.refresh();
    } catch {
      show("Could not archive imported tasks", "danger");
    } finally {
      setArchiving(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setTaskOpen(true)}>
          Add Task
        </Button>
        {importedCount > 0 && (
          <Button variant="secondary" size="sm" icon={<Archive className="h-3.5 w-3.5" />} onClick={handleArchive} loading={archiving}>
            Archive {importedCount} imported
          </Button>
        )}
      </div>

      <AssignTaskSheet
        open={taskOpen}
        onClose={() => setTaskOpen(false)}
        projects={[{ id: projectId, name: projectName }]}
        people={people}
        defaultProjectId={projectId}
        onAssigned={() => router.refresh()}
      />
    </>
  );
}
