import type { Team, NewTeam } from "@/domain/teams/team";
import type { TeamMember, NewTeamMember, TeamMemberInfo } from "@/domain/teams/team";
import type { DbRunner } from "@/infrastructure/db/transaction";

export interface TeamRepository {
  getById(id: string, db?: DbRunner): Promise<Team | null>;
  getByOrgId(orgId: string, db?: DbRunner): Promise<Team[]>;
  create(data: NewTeam, db?: DbRunner): Promise<Team>;
  update(id: string, data: Partial<NewTeam>, db?: DbRunner): Promise<Team>;
  archive(id: string, db?: DbRunner): Promise<Team>;
}

export interface TeamMemberRepository {
  getByTeamId(teamId: string, db?: DbRunner): Promise<TeamMember[]>;
  getByPersonId(personId: string, db?: DbRunner): Promise<TeamMember[]>;
  getMembersWithInfo(teamId: string, db?: DbRunner): Promise<TeamMemberInfo[]>;
  create(data: NewTeamMember, db?: DbRunner): Promise<TeamMember>;
  remove(teamId: string, personId: string, db?: DbRunner): Promise<void>;
  removeAllForTeam(teamId: string, db?: DbRunner): Promise<void>;
}
