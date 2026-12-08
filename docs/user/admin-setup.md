---
title: Admin Setup
description: Configure your KEPT workspace, manage members and teams, set roles and permissions, and connect the services KEPT depends on.
---

# Admin Setup

Everything an owner, CEO, admin, or manager can change about a KEPT workspace lives on the **Settings** page. This page covers what each card does, who can see it, and how roles and permissions work.

## Who is an admin

The **Settings** link in the sidebar is only visible to these roles:

| Role | Label shown in the UI |
| --- | --- |
| `owner` | Owner |
| `ceo` | CEO |
| `admin` | Admin |
| `manager` | Manager |

Other roles — **Team lead**, **Developer**, **QA**, **Business development** — see their work views but no Settings page.

> **Note**
> **Team lead** can see Overview, My Team, Weekly Plan, and People, and can manage teams and assign work inside their own team. They do not get organization-wide settings, member invitations, or project imports.

## The Settings page

Settings is a stack of cards. Some are personal and visible to everyone; the rest are manager-only.

### Profile

Shows your **Name**, **Email**, **Role**, and **Organization**. If your workspace is in a trial, a **Trial** row shows the remaining days ("1 day left", "14 days left") or "Expired — upgrade to continue".

### Workspace

Two rows: **Name** and **Timezone**. The timezone is the one you chose during onboarding and drives work dates for everyone in the workspace.

### Appearance

A **Theme** row with a switcher offering **System**, **Light**, and **Dark**. You can also change the theme from the command palette (`⌘K` / `Ctrl+K` → **Use system theme**, **Use light theme**, **Use dark theme**).

### Workday

A summary of how the working day is enforced. It is currently read-only:

- **Working days** — Monday – Friday.
- **Timezone** — your workspace timezone.
- **Require Check-In** — Enabled.
- **Require Day Close** — Enabled.
- **Require Check-Out** — Enabled.
- **Daily updates** — Required for active tasks.

### Service Status

Shows the health of the services KEPT depends on. Press **Refresh** to re-check. Each row reports **Connected**, **Error**, or **Not configured**:

- **Database**
- **Auth**
- **OpenAI**
- **LongCat**
- **Storage**
- **GitHub**

The header shows the overall result: **healthy**, **degraded**, or **partial**.

### Authentication

Shows the active identity provider. In development mode the badge reads **Development** and the footnote explains that real authentication requires setting `AUTH_PROVIDER` and the matching credentials. See the [Developer Guide](./developer-guide).

### AI providers

The single place AI is configured. Each organisation connects OpenAI, Google Gemini and/or LongCat, selects models, and sets a primary provider plus ordered fallbacks. The card shows connected providers, the active configuration, and a setup-required message when no routing is configured.

### Project imports

A short card with an **Open** link to the Imports page, and the explanation: "Upload a ZIP of project docs. AI extracts facts, responsibilities, and context, then you approve the new project."

### Integrations

Explains what the GitHub connection does: "GitHub activity is matched to projects automatically and shown as evidence on each project's Overview and Activity tabs. It is not used for productivity tracking." See [Integrations](./integrations).

## Members

The **Members** card lists everyone in the workspace, split into **Active (n)** and **Pending (n)**.

To invite someone:

1. Press **Invite Member**.
2. Enter the **Email address**.
3. Choose a role: **Developer**, **Team Lead**, **QA**, or **Admin**.
4. Press **Send Invite**.

Pending invites show the role and the date the invite was sent, and the **X** button next to a pending invite revokes it.

> **Warning**
> Invite links expire **7 days** after they are sent. If someone reports an expired invite, revoke the old one and send a new one.

## Teams

The **Teams** card groups developers under team leads.

To create a team:

1. Press **Create Team**.
2. Enter the **Team name** (for example, "Backend Team").
3. Optionally choose a **Lead**.
4. Press **Create**.

Add members with the **Add member...** dropdown, remove them with the same control, and archive a team with the trash icon.

> **Note**
> A team lead can see their team's tasks, people, and escalations on the **My Team** page. If a team lead opens **My Team** and sees "No team assigned", an admin has not yet set them as the lead of any team.

## Roles and permissions

Roles are assigned in two places: when you invite someone, and later from their person page.

All eight roles can be assigned. Invitations and the role-change dropdown offer every role **except Owner**; only an owner can grant **Owner** (through the role-change control). New Neon Auth users start as **Developer** and are promoted by an owner, admin or manager. In QA/demo mode the login page lists one demo persona per role.

| Role | Typical job |
| --- | --- |
| Owner | Workspace owner. The only role that can assign the Owner role. |
| CEO | Executive visibility across the whole workspace. |
| Admin | Manages members, teams, settings, and projects. |
| Manager | Plans weeks, assigns work, and sees all projects. |
| Team Lead | Manages a team and its work. |
| Developer | Owns and updates tasks. |
| QA | Tests work sent to QA. |
| Business development | Client-facing work. |

Permission highlights:

- **Owner** — everything, including `organization:delete` and assigning the Owner role.
- **CEO / Admin / Manager** — manage members, teams, projects, weekly plans, and settings.
- **Team Lead** — manage teams, create and assign tasks, edit any task, manage the weekly plan, but no member administration and no organization management.
- **Developer / QA** — update their own tasks, send work to QA (developers), and view their projects and commitments.
- **Business development** — view projects and clients, create projects and commitments.

Visibility follows the same split. **Owner**, **CEO**, **Admin**, and **Manager** can see every project in the workspace. A **Team Lead** sees their own assignments plus the projects of the teams they lead. A **Developer** or **QA** only sees projects they are assigned to or own a task on.

> **Note**
> Project visibility is enforced in the interface, the API, the application layer, the repository layer, and the database itself. Hiding a page in the UI is not what protects the data.

## Changing a person's role or status

Open **People**, then **View** a person. Managers see the **Role & Status** card:

- **Change role** — pick any role: **Owner**, **CEO**, **Admin**, **Manager**, **Team Lead**, **Developer**, **QA**, or **Business Development**, then press **Update**. The **Owner** option is only offered to owners.
- **Deactivate** — removes the person from the workspace without deleting their history. Press **Reactivate** to restore them.

Before deactivating, KEPT shows a review sheet with **Active tasks**, **Project assignments**, **Open commitments**, and **QA assigned**. If there is active work, reassign or resolve it first, or press **Deactivate anyway**.

Two rules are enforced server-side:

- You cannot demote the last active owner ("Cannot demote the last owner").
- Only an owner can assign the Owner role ("Only owners can assign owner role").

> **Tip**
> Deactivate someone instead of deleting them. Their past updates stay attached to the work and the audit trail.

## Environment setup

Provider configuration (database, authentication, AI providers, storage, GitHub) is done with environment variables, not in the UI. See the [Developer Guide](./developer-guide) for the full list and the service-status mapping.

**Next:** [Daily Workflow](./daily-workflow) — how a normal working day inside KEPT looks.
