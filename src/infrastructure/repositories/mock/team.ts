import type { Team, NewTeam } from "@/domain/teams/team";
import type { TeamMember, NewTeamMember, TeamMemberInfo } from "@/domain/teams/team";
import type { TeamRepository, TeamMemberRepository } from "@/infrastructure/repositories/contracts/team";
import { seedTeams, seedTeamMembers, seedPeople } from "@/mocks/fixtures/seed-data";
import { generateId } from "@/lib/utils";

export class MockTeamRepository implements TeamRepository {
  private teams: Map<string, Team> = new Map();

  constructor() {
    for (const t of seedTeams) {
      this.teams.set(t.id, { ...t });
    }
  }

  async getById(id: string): Promise<Team | null> {
    return this.teams.get(id) ?? null;
  }

  async getByOrgId(orgId: string): Promise<Team[]> {
    return [...this.teams.values()].filter((t) => t.orgId === orgId && !t.archived);
  }

  async create(data: NewTeam): Promise<Team> {
    const team: Team = {
      id: generateId(),
      orgId: data.orgId,
      name: data.name,
      leadId: data.leadId ?? null,
      archived: false,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.teams.set(team.id, team);
    return team;
  }

  async update(id: string, data: Partial<NewTeam>): Promise<Team> {
    const team = this.teams.get(id);
    if (!team) throw new Error(`Team ${id} not found`);
    Object.assign(team, data, { updatedAt: new Date() });
    return team;
  }

  async archive(id: string): Promise<Team> {
    const team = this.teams.get(id);
    if (!team) throw new Error(`Team ${id} not found`);
    team.archived = true;
    team.updatedAt = new Date();
    return team;
  }
}

export class MockTeamMemberRepository implements TeamMemberRepository {
  private members: Map<string, TeamMember> = new Map();

  constructor() {
    for (const m of seedTeamMembers) {
      this.members.set(m.id, { ...m });
    }
  }

  async getByTeamId(teamId: string): Promise<TeamMember[]> {
    return [...this.members.values()].filter((m) => m.teamId === teamId);
  }

  async getByPersonId(personId: string): Promise<TeamMember[]> {
    return [...this.members.values()].filter((m) => m.personId === personId);
  }

  async getMembersWithInfo(teamId: string): Promise<TeamMemberInfo[]> {
    const memberRows = await this.getByTeamId(teamId);
    const peopleMap = new Map(seedPeople.map((p) => [p.id, p]));
    return memberRows.map((m) => {
      const person = peopleMap.get(m.personId);
      return {
        personId: m.personId,
        personName: person?.name ?? "Unknown",
        personRole: person?.role ?? "developer",
        personEmail: person?.email ?? "",
      };
    });
  }

  async create(data: NewTeamMember): Promise<TeamMember> {
    const member: TeamMember = {
      id: generateId(),
      teamId: data.teamId,
      personId: data.personId,
      createdAt: new Date(),
    };
    this.members.set(member.id, member);
    return member;
  }

  async remove(teamId: string, personId: string): Promise<void> {
    for (const [id, member] of this.members) {
      if (member.teamId === teamId && member.personId === personId) {
        this.members.delete(id);
        return;
      }
    }
  }

  async removeAllForTeam(teamId: string): Promise<void> {
    for (const [id, member] of this.members) {
      if (member.teamId === teamId) {
        this.members.delete(id);
      }
    }
  }
}
