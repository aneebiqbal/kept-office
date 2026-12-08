"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AssignTaskSheet } from "@/components/task/assign-task-sheet";

interface PersonAssignButtonProps {
  personId: string;
  people: Array<{ id: string; name: string; role: string }>;
  projects: Array<{ id: string; name: string; slug: string }>;
}

export function PersonAssignButton({ personId, people, projects }: PersonAssignButtonProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const personName = people.find((p) => p.id === personId)?.name;

  return (
    <>
      <Button icon={<Zap className="h-3.5 w-3.5" />} onClick={() => setOpen(true)}>
        Assign Work
      </Button>
      <AssignTaskSheet
        open={open}
        onClose={() => setOpen(false)}
        projects={projects.map((p) => ({ id: p.id, name: p.name }))}
        people={people.map((p) => ({ id: p.id, name: p.name }))}
        defaultAssigneeId={personId}
        onAssigned={() => router.refresh()}
      />
      {personName && <span className="sr-only">{personName}</span>}
    </>
  );
}
