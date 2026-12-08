"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { MessageSquare, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { AssignTaskSheet } from "@/components/task/assign-task-sheet";

interface ProjectToolbarProps {
  projectId: string;
  projectName: string;
  status: string;
  canManage: boolean;
  people: Array<{ id: string; name: string; role: string }>;
  projects: Array<{ id: string; name: string; slug: string }>;
}

export function ProjectToolbar({ projectId, projectName: _projectName, status, canManage, people, projects }: ProjectToolbarProps) {
  const router = useRouter();
  const [assignOpen, setAssignOpen] = useState(false);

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
