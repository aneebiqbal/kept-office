import type { LucideIcon } from "lucide-react";
import { ORGANIZATION_ROLE_LABELS, type OrganizationRole } from "@/domain/types";
import {
  Calendar,
  CalendarRange,
  ClipboardCheck,
  FolderKanban,
  Inbox,
  LayoutDashboard,
  ListChecks,
  Settings,
  User,
  Users,
} from "lucide-react";

export type UserRole = OrganizationRole;

export const LEAD_ROLES: UserRole[] = ["owner", "admin", "ceo", "manager", "team_lead"];
export const MANAGER_ROLES: UserRole[] = ["owner", "admin", "ceo", "manager"];
export const ALL_ROLES: UserRole[] = [...LEAD_ROLES, "developer", "qa", "bd"];

export interface NavItemDef {
  id: string;
  href: string;
  label: string;
  icon: LucideIcon;
  roles: UserRole[];
}

export const NAV: NavItemDef[] = [
  { id: "overview", href: "/overview", label: "Overview", icon: LayoutDashboard, roles: LEAD_ROLES },
  { id: "team-overview", href: "/team-overview", label: "My Team", icon: User, roles: LEAD_ROLES },
  { id: "weekly-plan", href: "/weekly-plan", label: "Weekly Plan", icon: CalendarRange, roles: LEAD_ROLES },
  { id: "people", href: "/people", label: "People", icon: Users, roles: LEAD_ROLES },
  { id: "today", href: "/today", label: "Today", icon: ListChecks, roles: ALL_ROLES },
  { id: "this-week", href: "/this-week", label: "This Week", icon: Calendar, roles: ["developer", "qa", "team_lead", "bd"] },
  { id: "inbox", href: "/inbox", label: "Inbox", icon: Inbox, roles: ALL_ROLES },
  { id: "projects", href: "/projects", label: "Projects", icon: FolderKanban, roles: ALL_ROLES },
  {
    id: "qa-dashboard",
    href: "/qa-dashboard",
    label: "QA",
    icon: ClipboardCheck,
    roles: ["qa", "owner", "admin", "ceo", "manager", "team_lead"],
  },
  { id: "settings", href: "/settings", label: "Settings", icon: Settings, roles: MANAGER_ROLES },
];

export const NAV_GROUPS: { label: string; ids: string[] }[] = [
  { label: "Team", ids: ["overview", "team-overview", "weekly-plan", "people"] },
  { label: "My work", ids: ["today", "this-week", "inbox"] },
  { label: "Delivery", ids: ["projects", "qa-dashboard"] },
  { label: "Account", ids: ["settings"] },
];

export const ROLE_LABEL = ORGANIZATION_ROLE_LABELS;
