"use client";

import { useEffect, useState } from "react";
import { Users } from "lucide-react";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { cn } from "@/lib/utils";
import { useToast } from "@/components/ui/toast";

export interface TeamPerson {
  id: string;
  name: string;
}

export interface AssignTeamSheetProps {
  open: boolean;
  onClose: () => void;
  projectId: string;
  people: TeamPerson[];
  currentOwnerId: string | null;
  currentContributorIds: string[];
  onSaved?: () => void;
}

/**
 * Project ownership in one quick sheet:
 * Primary Owner + Contributors. Assigning a project never creates tasks.
 */
export function AssignTeamSheet({
  open,
  onClose,
  projectId,
  people,
  currentOwnerId,
  currentContributorIds,
  onSaved,
}: AssignTeamSheetProps) {
  const { show } = useToast();
  const [ownerId, setOwnerId] = useState(currentOwnerId ?? "");
  const [contributors, setContributors] = useState<string[]>(currentContributorIds);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setOwnerId(currentOwnerId ?? "");
      setContributors(currentContributorIds);
    }
  }, [open, currentOwnerId, currentContributorIds]);

  function toggleContributor(id: string) {
    setContributors((prev) =>
      prev.includes(id) ? prev.filter((c) => c !== id) : [...prev, id],
    );
  }

  async function handleSave() {
    if (!ownerId) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/assignments`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ownerId, contributorIds: contributors }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.error ?? "Could not save team", "danger");
        return;
      }
      show("Project team saved");
      onSaved?.();
      onClose();
    } catch {
      show("Could not save team. Please try again.", "danger");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Assign team"
      description="Who is working on this project. This does not create tasks."
      footer={
        <div className="flex gap-2">
          <Button onClick={handleSave} disabled={!ownerId} loading={submitting} icon={<Users className="h-3.5 w-3.5" />} className="flex-1">
            Save
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        <FormField label="Primary Owner" htmlFor="team-owner">
          <Select id="team-owner" value={ownerId} onChange={(e) => setOwnerId(e.target.value)}>
            <option value="">Choose owner…</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </FormField>

        <FormField label="Contributors" htmlFor="team-contributors" optional>
          <div className="space-y-1.5">
            {people
              .filter((p) => p.id !== ownerId)
              .map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleContributor(p.id)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-[13.5px] transition-all duration-150",
                    contributors.includes(p.id)
                      ? "border-primary bg-primary-subtle text-primary"
                      : "border-border-subtle text-text-secondary hover:border-border hover:bg-surface-muted",
                  )}
                >
                  <span>{p.name}</span>
                  {contributors.includes(p.id) && <span className="text-[11px] font-medium">Contributor</span>}
                </button>
              ))}
          </div>
        </FormField>
      </div>
    </Sheet>
  );
}
