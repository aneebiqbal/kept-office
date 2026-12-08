"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { MessageSquare, Zap, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { AssignTaskSheet } from "@/components/task/assign-task-sheet";
import { useToast } from "@/components/ui/toast";

interface ProjectToolbarProps {
  projectId: string;
  projectName: string;
  status: string;
  canManage: boolean;
  people: Array<{ id: string; name: string; role: string }>;
  projects: Array<{ id: string; name: string; slug: string }>;
}

export function ProjectToolbar({ projectId, projectName, status, canManage, people, projects }: ProjectToolbarProps) {
  const router = useRouter();
  const { show } = useToast();
  const [assignOpen, setAssignOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    if (!confirm(`Delete "${projectName}"? This cannot be undone.`)) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/projects/${projectId}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        show(data.error ?? "Could not delete project", "danger");
        return;
      }
      show("Project deleted");
      router.push("/projects");
      router.refresh();
    } catch {
      show("Could not delete project", "danger");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <StatusBadge status={status} />
      {canManage && (
        <>
          <Button variant="secondary" size="sm" icon={<Zap className="h-3.5 w-3.5" />} onClick={() => setAssignOpen(true)}>
            Assign work
          </Button>
          <Link href={`/projects/${projectId}/client`}>
            <Button variant="secondary" size="sm" icon={<MessageSquare className="h-3.5 w-3.5" />}>
              Client
            </Button>
          </Link>
          <Button variant="destructive" size="sm" icon={<Trash2 className="h-3.5 w-3.5" />} loading={deleting} onClick={handleDelete}>
            Delete
          </Button>
          <AssignTaskSheet
            open={assignOpen}
            onClose={() => setAssignOpen(false)}
            projects={projects.map((p) => ({ id: p.id, name: p.name }))}
            people={people}
            defaultProjectId={projectId}
            onAssigned={() => router.refresh()}
          />
        </>
      )}
    </div>
  );
}
