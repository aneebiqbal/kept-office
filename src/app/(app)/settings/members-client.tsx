"use client";

import { useState, useEffect, useCallback } from "react";
import { UserPlus, Mail, X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { useToast } from "@/components/ui/toast";
import { INVITABLE_ROLES, organizationRoleLabel } from "@/domain/types";

export interface Member {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
}

interface Invite {
  purpose?: "member" | "admin_access";
  id: string;
  email: string;
  role: string;
  status: string;
  createdAt: string;
  expiresAt: string;
}

export const ROLE_OPTIONS = INVITABLE_ROLES.map((value) => ({
  value,
  label: organizationRoleLabel(value),
}));

export function MembersClient({
  initialMembers,
  neonDelivery = false,
}: {
  initialMembers: Member[];
  neonDelivery?: boolean;
}) {
  const { show } = useToast();
  const [members] = useState<Member[]>(initialMembers);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [showInvite, setShowInvite] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("developer");
  const [loading, setLoading] = useState(false);
  const [canEnableAdmins, setCanEnableAdmins] = useState(false);
  const [needsSignIn, setNeedsSignIn] = useState(false);

  const loadInvites = useCallback(async () => {
    try {
      const res = await fetch("/api/invites");
      if (res.ok) {
        const data = await res.json();
        setInvites(data.invites ?? []);
        setCanEnableAdmins(data.canEnableAdmins === true);
        setNeedsSignIn(false);
      } else if (neonDelivery && res.status === 401) setNeedsSignIn(true);
    } catch {
      // ignore
    }
  }, [neonDelivery]);

  useEffect(() => {
    loadInvites();
  }, [loadInvites]);

  async function sendInvite() {
    if (!inviteEmail.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: inviteEmail.trim(), role: inviteRole }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (neonDelivery && res.status === 401) setNeedsSignIn(true);
        show(data.error ?? "Failed to send invite", "danger");
        return;
      }
      if (data.emailDelivered === false && typeof data.inviteUrl === "string") {
        try {
          await navigator.clipboard.writeText(data.inviteUrl);
          show("Email not sent locally. Invite link copied to clipboard.");
        } catch {
          show(
            `Email not sent locally. Invite link: ${data.inviteUrl}`,
            "danger",
          );
        }
        setInviteEmail("");
        setInviteRole("developer");
        setShowInvite(false);
        loadInvites();
        return;
      }
      show(`Invite sent to ${inviteEmail.trim()}`);
      setInviteEmail("");
      setInviteRole("developer");
      setShowInvite(false);
      loadInvites();
    } catch {
      show("Failed to send invite", "danger");
    } finally {
      setLoading(false);
    }
  }

  async function enableAdmin(memberId: string) {
    setLoading(true);
    try {
      const res = await fetch("/api/invites/neon/admin-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ memberId }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.error || "Could not enable invitations");
      show(
        data.alreadyEnabled
          ? "Invitation access is already enabled."
          : "Neon invitation access email sent.",
      );
      loadInvites();
    } catch (error) {
      show(
        error instanceof Error ? error.message : "Could not enable invitations",
        "danger",
      );
    } finally {
      setLoading(false);
    }
  }
  async function revokeInvite(inviteId: string) {
    try {
      const res = await fetch(`/api/invites/${inviteId}/revoke`, {
        method: "POST",
      });
      if (!res.ok) {
        show("Failed to revoke invite", "danger");
        return;
      }
      show("Invite revoked");
      loadInvites();
    } catch {
      show("Failed to revoke invite", "danger");
    }
  }

  const pendingInvites = invites.filter((i) => i.status === "pending");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-text">Members</h3>
        <Button
          size="sm"
          variant="secondary"
          onClick={() => setShowInvite(!showInvite)}
          icon={<UserPlus className="h-3 w-3" />}
        >
          Invite Member
        </Button>
      </div>

      {showInvite && (
        <Card className="p-4">
          <div className="space-y-3">
            <Input
              placeholder="Email address"
              type="email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
            />
            <div className="flex gap-2">
              <select
                className="flex-1 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value)}
              >
                {ROLE_OPTIONS.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
              <Button
                onClick={sendInvite}
                disabled={
                  !inviteEmail.trim() ||
                  loading ||
                  (neonDelivery && needsSignIn)
                }
              >
                {loading ? "Sending..." : "Send Invite"}
              </Button>
            </div>
          </div>
        </Card>
      )}

      {neonDelivery && (
        <p className="text-xs text-text-muted">
          Invitations are sent by Neon.{" "}
          {needsSignIn && (
            <a className="underline" href="/login?redirect=%2Fsettings">
              Sign in again to continue
            </a>
          )}
        </p>
      )}
      {/* Active Members */}
      <div className="space-y-2">
        <p className="text-xs font-medium text-text-faint uppercase tracking-wider">
          Active ({members.filter((m) => m.active).length})
        </p>
        {members
          .filter((m) => m.active)
          .map((member) => (
            <div
              key={member.id}
              className="flex items-center gap-3 rounded-lg border border-border-subtle px-4 py-3"
            >
              <Avatar name={member.name} size="sm" />
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-text truncate">
                  {member.name}
                </div>
                <div className="text-xs text-text-faint truncate">
                  {member.email}
                </div>
              </div>
              {neonDelivery &&
                canEnableAdmins &&
                ["owner", "ceo", "admin", "manager"].includes(member.role) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={loading}
                    onClick={() => enableAdmin(member.id)}
                  >
                    Enable invitations
                  </Button>
                )}
              <Badge tone="neutral">
                {organizationRoleLabel(member.role)}
              </Badge>
            </div>
          ))}
      </div>

      {/* Pending Invites */}
      {pendingInvites.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-medium text-text-faint uppercase tracking-wider">
            Pending ({pendingInvites.length})
          </p>
          {pendingInvites.map((invite) => (
            <div
              key={invite.id}
              className="flex items-center gap-3 rounded-lg border border-border-subtle px-4 py-3"
            >
              <Mail className="h-4 w-4 text-text-faint" />
              <div className="flex-1 min-w-0">
                <div className="text-sm text-text truncate">{invite.email}</div>
                <div className="text-xs text-text-faint">
                  {invite.purpose === "admin_access"
                    ? "Invitation access"
                    : organizationRoleLabel(invite.role)}{" "}
                  · Sent {new Date(invite.createdAt).toLocaleDateString()}
                </div>
              </div>
              <Badge tone="warning">Pending</Badge>
              <button
                onClick={() => revokeInvite(invite.id)}
                className="rounded p-1 text-text-faint hover:text-danger"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
