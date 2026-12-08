/**
 * All fictional demo content for the marketing site.
 * Believable, safe, and centralized — never scatter fake project content through components.
 */

export const DEMO_ORG = "Northbeam Studio";

export const DEMO_TEAM = [
  { id: "hassan", name: "Hassan", role: "Developer", initials: "H" },
  { id: "mazar", name: "Mazar", role: "QA", initials: "M" },
  { id: "suhaib", name: "Suhaib", role: "Developer", initials: "S" },
  { id: "anas", name: "Anas", role: "Developer", initials: "A" },
] as const;

export type DemoPersonId = (typeof DEMO_TEAM)[number]["id"];

export const DEMO_PROJECTS = ["Mythos", "NuHerbs", "Relay", "TechVenture"] as const;

/** Avatar tone classes mirroring the app's palette. */
export const AVATAR_TONES: Record<string, string> = {
  hassan: "bg-blue-50 text-blue-600",
  mazar: "bg-teal-50 text-teal-600",
  suhaib: "bg-violet-50 text-violet-600",
  anas: "bg-amber-50 text-amber-600",
};

export function avatarTone(id: string): string {
  return AVATAR_TONES[id] ?? "bg-slate-100 text-slate-600";
}

/* ------------------------------------------------------------------ */
/* Problem sequence fragments                                          */
/* ------------------------------------------------------------------ */

export const SCATTERED_FRAGMENTS = [
  {
    id: "client",
    source: "Slack · #mythos",
    icon: "message",
    lines: ["Client", "“Can this be live Friday?”"],
    meta: "Yesterday, 4:12 PM",
  },
  {
    id: "pr",
    source: "GitHub · Mythos",
    icon: "git",
    lines: ["PR #214 · Add OTP flow", "Approved · 2 reviews"],
    meta: "Merged 3 hours ago",
  },
  {
    id: "status",
    source: "Status update",
    icon: "status",
    lines: ["Developer", "“Still working on auth.”"],
    meta: "No details · 2 days ago",
  },
  {
    id: "notes",
    source: "Handover notes",
    icon: "notes",
    lines: ["Old project notes", "“…v2 decisions, see drive”"],
    meta: "Updated 8 months ago",
  },
] as const;

/* ------------------------------------------------------------------ */
/* Knowledge import                                                    */
/* ------------------------------------------------------------------ */

export const KNOWLEDGE_CATEGORIES = [
  { id: "architecture", label: "Architecture", detail: "Next.js app · Supabase auth · Neon Postgres" },
  { id: "decisions", label: "Decisions", detail: "Stripe invoicing selected over Paddle" },
  { id: "client-history", label: "Client history", detail: "Net 60 terms agreed in March" },
  { id: "pr-history", label: "PR history", detail: "214 PRs · auth flows, invoicing, QA" },
  { id: "completed", label: "Completed work", detail: "Invoice module shipped in v2.1" },
  { id: "deployment", label: "Deployment", detail: "Vercel · last verified 6 weeks ago" },
] as const;

export const KNOWLEDGE_ITEMS = [
  "Architecture",
  "Client history",
  "Decisions",
  "Past PRs",
] as const;

export const WORK_ITEMS = [
  "Complete authentication module",
  "Fix questionnaire persistence",
  "QA release candidate",
] as const;

/* ------------------------------------------------------------------ */
/* Weekly plan                                                         */
/* ------------------------------------------------------------------ */

export interface DemoTask {
  id: string;
  title: string;
  project: string;
  assignee: DemoPersonId | null;
  due: string;
}

export const WEEKLY_INITIAL_TASKS: DemoTask[] = [
  { id: "t-auth", title: "Complete authentication module", project: "Mythos", assignee: "hassan", due: "Due today" },
  { id: "t-qa", title: "QA release candidate", project: "Mythos", assignee: "mazar", due: "Due Thursday" },
  { id: "t-relay", title: "Relay lead flow", project: "Relay", assignee: "suhaib", due: "Due Friday" },
  { id: "t-inbox", title: "Fix questionnaire persistence", project: "NuHerbs", assignee: null, due: "Due Friday" },
];

export const ASSIGNABLE_TASKS: Array<Omit<DemoTask, "assignee">> = [
  { id: "t-net60", title: "Verify Net 60 invoicing live", project: "Mythos", due: "Due Friday" },
  { id: "t-questionnaire", title: "Fix questionnaire persistence", project: "NuHerbs", due: "Due Friday" },
  { id: "t-onboarding", title: "Update onboarding copy", project: "Relay", due: "Due next week" },
];

/* ------------------------------------------------------------------ */
/* Today demo                                                          */
/* ------------------------------------------------------------------ */

export const TODAY_TASKS = [
  {
    id: "today-auth",
    title: "Complete authentication module",
    project: "Mythos",
    due: "Due today",
    status: "active" as const,
    updated: false,
    note: null as string | null,
  },
  {
    id: "today-questionnaire",
    title: "Fix questionnaire persistence",
    project: "NuHerbs",
    due: "Due Friday",
    status: "active" as const,
    updated: false,
    note: null as string | null,
  },
  {
    id: "today-support",
    title: "Support inbox triage",
    project: "TechVenture",
    due: "Due today",
    status: "active" as const,
    updated: true,
    note: "Cleared 3 tickets this morning.",
  },
];

export const UPDATE_CHOICES = [
  { id: "progress", label: "Progress", hint: "Moved forward — share what changed" },
  { id: "blocked", label: "Blocked", hint: "Something is in the way" },
  { id: "no-activity", label: "No activity", hint: "Didn’t get to it today" },
  { id: "completed", label: "Completed", hint: "It’s done" },
] as const;

/* ------------------------------------------------------------------ */
/* Client intelligence                                                 */
/* ------------------------------------------------------------------ */

export const CLIENT_MESSAGE = "Did we ever finish the Net 60 invoice option?";

export const CONTEXT_CARDS = [
  { id: "decision", kind: "Decision", text: "Stripe invoicing selected", tone: "info" as const },
  { id: "completed", kind: "Completed work", text: "Net 60 option added", tone: "success" as const },
  { id: "deployment", kind: "Deployment", text: "Not verified", tone: "warning" as const },
];

export const KEPT_REPLY =
  "The Net 60 option was included in the invoice work. I’ll check the current deployed version as well before I confirm it’s live.";

export const CLAIM_CHECKS = [
  { id: "supported", label: "Supported", detail: "Matches completed invoice work", ok: true },
  { id: "deploy", label: "Deployment not verified", detail: "Last verified 6 weeks ago", ok: false },
];

export const CLIENT_TASK_MESSAGE = "OTP still redirects in a loop.";

export const CLIENT_COMMITMENT_REPLY = "I’ll send the updated build Friday.";

/* ------------------------------------------------------------------ */
/* Day close                                                           */
/* ------------------------------------------------------------------ */

export const DAY_CLOSE_TASKS = [
  { id: "dc-auth", title: "Authentication", detail: "Progress updated", state: "done" as const },
  { id: "dc-support", title: "Support", detail: "No activity", state: "done" as const },
  { id: "dc-questionnaire", title: "Questionnaire", detail: "Needs update", state: "pending" as const },
];

/* ------------------------------------------------------------------ */
/* Admin overview                                                      */
/* ------------------------------------------------------------------ */

export const ADMIN_STATS = [
  { id: "cleared", label: "Cleared today", value: "4/5", hint: "On track", tone: "success" as const },
  { id: "blocked", label: "Blocked", value: "1", hint: "Needs attention", tone: "danger" as const },
  { id: "commitments", label: "Commitments due", value: "2", hint: "Promises with dates", tone: "warning" as const },
  { id: "inbox", label: "Needs response", value: "1", hint: "Client message", tone: "info" as const },
];

export const ADMIN_ROWS = [
  {
    id: "hassan",
    name: "Hassan",
    week: "3 tasks · 2 completed",
    status: "All updated" as const,
    tone: "success" as const,
  },
  {
    id: "mazar",
    name: "Mazar",
    week: "2 tasks · QA in progress",
    status: "Blocked" as const,
    tone: "danger" as const,
    blocker: "Staging credentials expired",
  },
  {
    id: "suhaib",
    name: "Suhaib",
    week: "3 tasks · 1 completed",
    status: "2/3 updated" as const,
    tone: "warning" as const,
  },
  {
    id: "anas",
    name: "Anas",
    week: "2 tasks · 2 completed",
    status: "All updated" as const,
    tone: "success" as const,
  },
];

/* ------------------------------------------------------------------ */
/* Principles & differentiation                                        */
/* ------------------------------------------------------------------ */

export const PRINCIPLES = [
  {
    id: "surveillance",
    title: "Accountability without surveillance",
    body: "We track outcomes and evidence — never keystrokes, hours, or screenshots.",
  },
  {
    id: "human-decide",
    title: "AI suggests. Humans decide.",
    body: "Every AI action is a draft until a person confirms it. Nothing sends itself.",
  },
  {
    id: "knowledge",
    title: "Knowledge is not work.",
    body: "Context informs tasks; it never becomes one automatically. Admins decide.",
  },
  {
    id: "evidence",
    title: "Evidence beats status theater",
    body: "Updates are grounded in merged PRs, shipped work, and verified deployments.",
  },
] as const;

export const TRUST_POINTS = [
  "Tenant-isolated project data",
  "Role-based project access",
  "Human-approved AI actions",
  "Private project imports",
] as const;

export const TRADITIONAL_TOOLS = ["Tasks", "Comments", "Boards"] as const;
export const KEPT_PILLARS = [
  "Project knowledge",
  "Weekly ownership",
  "Client commitments",
  "Evidence",
  "Daily accountability",
] as const;

export const TOOL_CARDS = [
  { id: "linear", tool: "Linear", knows: "the task" },
  { id: "slack", tool: "Slack", knows: "the conversation" },
  { id: "github", tool: "GitHub", knows: "the code" },
] as const;
