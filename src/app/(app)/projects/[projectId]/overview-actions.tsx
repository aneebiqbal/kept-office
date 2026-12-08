"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Archive, Plus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AssignTeamSheet } from "@/components/task/assign-team-sheet";
import { AssignTaskSheet } from "@/components/task/assign-task-sheet";
import { useToast } from "@/components/ui/toast";

interface ProjectOverviewActionsProps {
  projectId: string;
  projectName: string;
  people: Array<{ id: string; name: string }>;
  currentOwnerId: string | null;
  currentContributorIds: string[];
  mode?: "both" | "team" | "archive";
  importedCount?: number;
}

export function ProjectOverviewActions({
  projectId,
  projectName,
  people,
  currentOwnerId,
  currentContributorIds,
  mode = "both",
  importedCount,
}: ProjectOverviewActionsProps) {
  const router = useRouter();
  const { show } = useToast();
  const [teamOpen, setTeamOpen] = useState(false);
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
        {(mode === "both" || mode === "team") && (
          <Button variant="secondary" size="sm" icon={<Users className="h-3.5 w-3.5" />} onClick={() => setTeamOpen(true)}>
            Assign Project
          </Button>
        )}
        {mode === "both" && (
          <Button size="sm" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setTaskOpen(true)}>
            Add Task
          </Button>
        )}
        {mode === "archive" && (
          <Button variant="secondary" size="sm" icon={<Archive className="h-3.5 w-3.5" />} onClick={handleArchive} loading={archiving}>
            Archive {importedCount} imported task{importedCount === 1 ? "" : "s"}
          </Button>
        )}
      </div>

      <AssignTeamSheet
        open={teamOpen}
        onClose={() => setTeamOpen(false)}
        projectId={projectId}
        people={people}
        currentOwnerId={currentOwnerId}
        currentContributorIds={currentContributorIds}
        onSaved={() => router.refresh()}
      />

      <AssignTaskSheet
        open={taskOpen}
        onClose={() => setTaskOpen(false)}
        projects={[{ id: projectId, name: projectName }]}
        people={people}
        defaultProjectId={projectId}
        defaultAssigneeId={currentOwnerId ?? undefined}
        onAssigned={() => router.refresh()}
      />
    </>
  );
}
