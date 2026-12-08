"use client";

import { useState, useEffect, useCallback } from "react";
import { Users, Plus, Trash2, UserPlus, ChevronDown, ChevronRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { useToast } from "@/components/ui/toast";

interface TeamMember {
  personId: string;
  personName: string;
  personRole: string;
  personEmail: string;
}

interface Team {
  id: string;
  name: string;
  leadId: string | null;
  members: TeamMember[];
}

export interface PersonOption {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
}

export function TeamsClient({ people }: { people: PersonOption[] }) {
  const { show } = useToast();
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newLeadId, setNewLeadId] = useState("");
  const [expandedTeam, setExpandedTeam] = useState<string | null>(null);

  const loadTeams = useCallback(async () => {
    try {
      const res = await fetch("/api/teams");
      if (res.ok) {
        const data = await res.json();
        setTeams(data.teams ?? []);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadTeams(); }, [loadTeams]);

  async function createTeam() {
    if (!newName.trim()) return;
    try {
      const res = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), leadId: newLeadId || null }),
      });
      if (!res.ok) {
        show("Failed to create team", "danger");
        return;
      }
      show("Team created");
      setNewName("");
      setNewLeadId("");
      setShowCreate(false);
      loadTeams();
    } catch {
      show("Failed to create team", "danger");
    }
  }

  async function archiveTeam(teamId: string) {
    try {
      const res = await fetch(`/api/teams/${teamId}`, { method: "DELETE" });
      if (!res.ok) {
        show("Failed to archive team", "danger");
        return;
      }
      show("Team archived");
      loadTeams();
    } catch {
      show("Failed to archive team", "danger");
    }
  }

  async function addMember(teamId: string, personId: string) {
    try {
      const res = await fetch(`/api/teams/${teamId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personId }),
      });
      if (!res.ok) {
        show("Failed to add member", "danger");
        return;
      }
      show("Member added");
      loadTeams();
    } catch {
      show("Failed to add member", "danger");
    }
  }

  async function removeMember(teamId: string, personId: string) {
    try {
      const res = await fetch(`/api/teams/${teamId}/members`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personId }),
      });
      if (!res.ok) {
        show("Failed to remove member", "danger");
        return;
      }
      show("Member removed");
      loadTeams();
    } catch {
      show("Failed to remove member", "danger");
    }
  }

  const leadPeople = people.filter((p) => p.role === "team_lead" || p.role === "admin" || p.role === "owner");

  if (loading) {
    return <div className="text-sm text-text-muted">Loading teams...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-text">Teams</h3>
        <Button size="sm" variant="secondary" onClick={() => setShowCreate(!showCreate)} icon={<Plus className="h-3 w-3" />}>
          Create Team
        </Button>
      </div>

      {showCreate && (
        <Card className="p-4">
          <div className="space-y-3">
            <Input
              placeholder="Team name (e.g. Backend Team)"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />
            <div className="flex gap-2">
              <select
                className="flex-1 rounded-lg border border-border-subtle bg-surface px-3 py-2 text-sm"
                value={newLeadId}
                onChange={(e) => setNewLeadId(e.target.value)}
              >
                <option value="">Select lead (optional)...</option>
                {leadPeople.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <Button onClick={createTeam} disabled={!newName.trim()}>Create</Button>
            </div>
          </div>
        </Card>
      )}

      {teams.length === 0 ? (
        <EmptyState icon={Users} title="No teams yet" description="Create teams to organize your developers under team leads." />
      ) : (
        <div className="space-y-2">
          {teams.map((team) => {
            const isExpanded = expandedTeam === team.id;
            const teamLead = people.find((p) => p.id === team.leadId);
            const nonMembers = people.filter(
              (p) => p.active && !team.members.some((m) => m.personId === p.id) && p.id !== team.leadId,
            );
            return (
              <Card key={team.id} className="p-0">
                <button
                  className="flex w-full items-center gap-3 px-4 py-3 text-left"
                  onClick={() => setExpandedTeam(isExpanded ? null : team.id)}
                >
                  {isExpanded ? <ChevronDown className="h-4 w-4 text-text-faint" /> : <ChevronRight className="h-4 w-4 text-text-faint" />}
                  <div className="flex-1">
                    <div className="text-sm font-medium text-text">{team.name}</div>
                    <div className="text-xs text-text-faint">
                      {teamLead ? `Lead: ${teamLead.name}` : "No lead"} · {team.members.length} members
                    </div>
                  </div>
                  <button
                    onClick={(e) => { e.stopPropagation(); archiveTeam(team.id); }}
                    className="rounded p-1 text-text-faint hover:text-danger"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </button>
                {isExpanded && (
                  <div className="border-t border-border-subtle px-4 py-3 space-y-2">
                    {team.members.length > 0 && (
                      <div className="space-y-1">
                        {team.members.map((member) => (
                          <div key={member.personId} className="flex items-center gap-2 text-sm">
                            <Avatar name={member.personName} size="xs" />
                            <span className="text-text">{member.personName}</span>
                            <Badge tone="neutral">{member.personRole}</Badge>
                            <button
                              onClick={() => removeMember(team.id, member.personId)}
                              className="ml-auto text-text-faint hover:text-danger"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                    {nonMembers.length > 0 && (
                      <div className="flex gap-2 items-center">
                        <select
                          className="flex-1 rounded-lg border border-border-subtle bg-surface px-2 py-1 text-xs"
                          onChange={(e) => {
                            if (e.target.value) {
                              addMember(team.id, e.target.value);
                              e.target.value = "";
                            }
                          }}
                          defaultValue=""
                        >
                          <option value="">Add member...</option>
                          {nonMembers.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                        <UserPlus className="h-3.5 w-3.5 text-text-faint" />
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
