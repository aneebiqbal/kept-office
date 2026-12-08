import { eq, and } from "drizzle-orm";
import type { Team, NewTeam } from "@/domain/teams/team";
import type { TeamMember, NewTeamMember, TeamMemberInfo } from "@/domain/teams/team";
import type { TeamRepository, TeamMemberRepository } from "@/infrastructure/repositories/contracts/team";
import { getDb } from "@/infrastructure/db";
import type { DbRunner } from "@/infrastructure/db/transaction";
import { teams, teamMembers, people } from "@/infrastructure/db/schema";

function rowToTeam(row: typeof teams.$inferSelect): Team {
  return {
    id: row.id,
    orgId: row.orgId,
    name: row.name,
    leadId: row.leadId,
    archived: row.archived,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function rowToTeamMember(row: typeof teamMembers.$inferSelect): TeamMember {
  return {
    id: row.id,
    teamId: row.teamId,
    personId: row.personId,
    createdAt: row.createdAt,
  };
}

export class PostgresTeamRepository implements TeamRepository {
  private db = getDb();

  async getById(id: string, db?: DbRunner): Promise<Team | null> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(teams).where(eq(teams.id, id)).limit(1);
    return rows[0] ? rowToTeam(rows[0]) : null;
  }

  async getByOrgId(orgId: string, db?: DbRunner): Promise<Team[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(teams)
      .where(and(eq(teams.orgId, orgId), eq(teams.archived, false)))
      .orderBy(teams.name);
    return rows.map(rowToTeam);
  }

  async create(data: NewTeam, db?: DbRunner): Promise<Team> {
    const runner = db ?? this.db;
    const rows = await runner.insert(teams).values({
      orgId: data.orgId,
      name: data.name,
      leadId: data.leadId ?? null,
    }).returning();
    return rowToTeam(rows[0]);
  }

  async update(id: string, data: Partial<NewTeam>, db?: DbRunner): Promise<Team> {
    const runner = db ?? this.db;
    const rows = await runner.update(teams).set({
      ...data,
      leadId: data.leadId !== undefined ? data.leadId : undefined,
      updatedAt: new Date(),
    }).where(eq(teams.id, id)).returning();
    return rowToTeam(rows[0]);
  }

  async archive(id: string, db?: DbRunner): Promise<Team> {
    const runner = db ?? this.db;
    const rows = await runner.update(teams).set({ archived: true, updatedAt: new Date() }).where(eq(teams.id, id)).returning();
    return rowToTeam(rows[0]);
  }
}

export class PostgresTeamMemberRepository implements TeamMemberRepository {
  private db = getDb();

  async getByTeamId(teamId: string, db?: DbRunner): Promise<TeamMember[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(teamMembers).where(eq(teamMembers.teamId, teamId));
    return rows.map(rowToTeamMember);
  }

  async getByPersonId(personId: string, db?: DbRunner): Promise<TeamMember[]> {
    const runner = db ?? this.db;
    const rows = await runner.select().from(teamMembers).where(eq(teamMembers.personId, personId));
    return rows.map(rowToTeamMember);
  }

  async getMembersWithInfo(teamId: string, db?: DbRunner): Promise<TeamMemberInfo[]> {
    const runner = db ?? this.db;
    const rows = await runner.select({
      personId: teamMembers.personId,
      personName: people.name,
      personRole: people.role,
      personEmail: people.email,
    }).from(teamMembers)
      .innerJoin(people, eq(teamMembers.personId, people.id))
      .where(eq(teamMembers.teamId, teamId))
      .orderBy(people.name);
    return rows;
  }

  async create(data: NewTeamMember, db?: DbRunner): Promise<TeamMember> {
    const runner = db ?? this.db;
    const rows = await runner.insert(teamMembers).values({
      teamId: data.teamId,
      personId: data.personId,
    }).onConflictDoNothing().returning();
    return rowToTeamMember(rows[0]);
  }

  async remove(teamId: string, personId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.delete(teamMembers).where(
      and(eq(teamMembers.teamId, teamId), eq(teamMembers.personId, personId)),
    );
  }

  async removeAllForTeam(teamId: string, db?: DbRunner): Promise<void> {
    const runner = db ?? this.db;
    await runner.delete(teamMembers).where(eq(teamMembers.teamId, teamId));
  }
}
