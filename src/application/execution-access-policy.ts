import type { Repositories } from "@/application/services";
import { seesAllOrgProjects } from "@/application/project-visibility";
import type { Task } from "@/domain/tasks/task";
import type { QATask } from "@/domain/qa/qa-task";

export interface AuthPerson {
  id: string;
  orgId: string | null;
  role: string;
}

export type EscalationLevel = "NORMAL" | "REMINDER" | "ATTENTION" | "URGENT" | "CRITICAL";

export type EscalationReason =
  | "UNSEEN"
  | "UNACKNOWLEDGED"
  | "NO_RECENT_UPDATE"
  | "DUE_SOON_NOT_STARTED"
  | "OVERDUE"
  | "BLOCKED_TOO_LONG"
  | "QA_CHANGES_PENDING"
  | "COMMITMENT_AT_RISK"
  | "MANUAL";

export interface EscalationState {
  level: EscalationLevel;
  reason: EscalationReason;
  detail: string;
  notifyAssignee: boolean;
  notifyLead: boolean;
  notifyAdmin: boolean;
}

/**
 * Centralized role-scope and escalation policy.
 *
 * All execution visibility decisions flow through this service.
 * Pages and APIs must not duplicate role/team/project scoping logic.
 */
export class ExecutionAccessPolicy {
  constructor(private repos: Repositories) {}

  /**
   * Owner/Admin/CEO/Manager see all org execution.
   */
  canViewOrganizationExecution(person: AuthPerson): boolean {
    return seesAllOrgProjects(person);
  }

  /**
   * Team Lead can view a team if they lead it.
   */
  async canViewTeam(person: AuthPerson, teamId: string): Promise<boolean> {
    if (this.canViewOrganizationExecution(person)) return true;
    if (person.role !== "team_lead") return false;
    const team = await this.repos.teams.getById(teamId);
    return team !== null && team.leadId === person.id;
  }

  /**
   * Can view a person if:
   * - Org-wide viewer
   * - Team Lead viewing direct report
   * - Self
   */
  async canViewPerson(person: AuthPerson, targetPersonId: string): Promise<boolean> {
    if (this.canViewOrganizationExecution(person)) return true;
    if (person.id === targetPersonId) return true;
    if (person.role !== "team_lead") return false;

    // Check if target is a direct report
    const teams = await this.repos.teams.getByOrgId(person.orgId!);
    const ledTeams = teams.filter((t) => t.leadId === person.id);
    for (const team of ledTeams) {
      const members = await this.repos.teamMembers.getByTeamId(team.id);
      if (members.some((m) => m.personId === targetPersonId)) return true;
    }
    return false;
  }

  /**
   * Can view project if assigned to it, leads the team assigned to it,
   * or has org-wide access.
   */
  async canViewProject(person: AuthPerson, projectId: string): Promise<boolean> {
    if (this.canViewOrganizationExecution(person)) return true;

    const assignments = await this.repos.projectAssignments.getByPerson(person.id);
    if (assignments.some((a) => a.projectId === projectId)) return true;

    const tasks = await this.repos.tasks.getByAssignee(person.id);
    if (tasks.some((t) => t.projectId === projectId)) return true;

    if (person.role === "team_lead" && person.orgId) {
      const teams = await this.repos.teams.getByOrgId(person.orgId);
      const ledTeams = teams.filter((t) => t.leadId === person.id);
      for (const team of ledTeams) {
        const members = await this.repos.teamMembers.getByTeamId(team.id);
        for (const member of members) {
          const memberAssignments = await this.repos.projectAssignments.getByPerson(member.personId);
          if (memberAssignments.some((a) => a.projectId === projectId)) return true;
          const memberTasks = await this.repos.tasks.getByAssignee(member.personId);
          if (memberTasks.some((t) => t.projectId === projectId)) return true;
        }
      }
    }

    return false;
  }

  /**
   * Can view task if:
   * - Org-wide viewer
   * - Task assignee
   * - Project member (via assignment or team lead scope)
   */
  async canViewTask(person: AuthPerson, task: Task): Promise<boolean> {
    if (this.canViewOrganizationExecution(person)) return true;
    if (task.assignedTo === person.id) return true;

    return this.canViewProject(person, task.projectId);
  }

  /**
   * Can assign tasks to a person if:
   * - Org-wide manager
   * - Team Lead assigning to direct report
   */
  async canAssignTaskTo(person: AuthPerson, targetPersonId: string): Promise<boolean> {
    if (this.canViewOrganizationExecution(person)) return true;
    if (person.role !== "team_lead") return false;
    if (!person.orgId) return false;

    const teams = await this.repos.teams.getByOrgId(person.orgId);
    const ledTeams = teams.filter((t) => t.leadId === person.id);
    for (const team of ledTeams) {
      const members = await this.repos.teamMembers.getByTeamId(team.id);
      if (members.some((m) => m.personId === targetPersonId)) return true;
    }
    return false;
  }

  /**
   * Can escalate a task if the user can view it and has management rights.
   */
  async canEscalateTask(person: AuthPerson, task: Task): Promise<boolean> {
    if (!await this.canViewTask(person, task)) return false;
    return this.canViewOrganizationExecution(person) || person.role === "team_lead";
  }

  /**
   * Can view QA task if:
   * - QA assignee
   * - Source task assignee
   * - Project member with scope
   * - Org-wide viewer
   */
  async canViewQa(person: AuthPerson, qaTask: QATask): Promise<boolean> {
    if (this.canViewOrganizationExecution(person)) return true;
    if (qaTask.assignedTo === person.id) return true;

    const sourceTask = await this.repos.tasks.getById(qaTask.sourceTaskId);
    if (!sourceTask) return false;
    if (sourceTask.assignedTo === person.id) return true;

    return this.canViewProject(person, qaTask.projectId);
  }
}
