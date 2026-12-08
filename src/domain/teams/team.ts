export interface Team {
  id: string;
  orgId: string;
  name: string;
  leadId: string | null;
  archived: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewTeam {
  orgId: string;
  name: string;
  leadId?: string | null;
}

export interface TeamMember {
  id: string;
  teamId: string;
  personId: string;
  createdAt: Date;
}

export interface NewTeamMember {
  teamId: string;
  personId: string;
}

export interface TeamWithMembers extends Team {
  members: TeamMemberInfo[];
}

export interface TeamMemberInfo {
  personId: string;
  personName: string;
  personRole: string;
  personEmail: string;
}
