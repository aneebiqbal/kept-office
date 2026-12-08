"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { organizationRoleLabel, ORGANIZATION_ROLE_LABELS, ORGANIZATION_ROLES } from "@/domain/types";

export const ROLE_OPTIONS = ORGANIZATION_ROLES.map((value) => ({
  value,
  label: ORGANIZATION_ROLE_LABELS[value],
}));

export function PersonRoleControl({
  personId,
  currentRole,
  isActive,
  isLastOwner,
  canChangeRole,
  canAssignOwner,
}: {
  personId: string;
  currentRole: string;
  isActive: boolean;
  isLastOwner: boolean;
  canChangeRole: boolean;
  canAssignOwner: boolean;
}) {
  const router = useRouter();
  const { show } = useToast();
  const [role, setRole] = useState(currentRole);
  const [busy, setBusy] = useState(false);

  async function handleRoleChange() {
    if (role === currentRole) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/people/${personId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.error ?? "Failed to change role", "danger");
        return;
      }
      show("Role updated");
      router.refresh();
    } catch {
      show("Failed to change role", "danger");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeactivate() {
    setBusy(true);
    try {
      const res = await fetch(`/api/people/${personId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ active: !isActive }),
      });
      const data = await res.json();
      if (!res.ok) {
        show(data.error ?? "Failed to update status", "danger");
        return;
      }
      show(isActive ? "Member deactivated" : "Member reactivated");
      router.refresh();
    } catch {
      show("Failed to update status", "danger");
    } finally {
      setBusy(false);
    }
  }

  const availableRoles = ROLE_OPTIONS.filter((r) =>
    r.value === "owner" ? canAssignOwner : canChangeRole,
  );

  const cantDemoteLastOwner = isLastOwner && role !== currentRole;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <span className="text-sm text-text-secondary">Current:</span>
        <Badge tone="neutral">{organizationRoleLabel(currentRole)}</Badge>
        <Badge tone={isActive ? "success" : "warning"}>{isActive ? "Active" : "Deactivated"}</Badge>
      </div>

      <div className="flex items-end gap-2">
        <div className="flex-1">
          <label className="mb-1.5 block text-[12px] font-medium text-text-secondary">Change role</label>
          <select
            className="w-full rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            disabled={busy}
          >
            {availableRoles.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>
        <Button
          size="sm"
          onClick={handleRoleChange}
          disabled={role === currentRole || busy || cantDemoteLastOwner}
          loading={busy}
        >
          Update
        </Button>
      </div>

      {cantDemoteLastOwner && (
        <p className="text-xs text-danger">Cannot demote the last owner. Assign another owner first.</p>
      )}

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant={isActive ? "secondary" : "primary"}
          onClick={handleDeactivate}
          disabled={busy || (isLastOwner && isActive)}
        >
          {isActive ? "Deactivate" : "Reactivate"}
        </Button>
        {isLastOwner && isActive && (
          <span className="text-xs text-text-faint">Last owner cannot be deactivated</span>
        )}
      </div>
    </div>
  );
}
