---
title: Getting Started
description: Create your KEPT account, set up your workspace, and get your first project and team in place.
---

# Getting Started

Create your account, set up your workspace, and reach the first moment of value — a task assigned to a developer and visible on their Today screen.

## 1. Create your account

Go to **/signup** and enter:

- **Name** — how the team will see you.
- **Work email** — this is also your sign-in identity.
- **Password** — at least 8 characters.

Authentication uses email and password or **Continue with Google**, both through Neon Auth.

> **Note**
> KEPT is currently free for the first 30 organizations during early access. No credit card is required.

After you submit, you are taken straight into onboarding.

If you already have an account, use **Sign in** at the bottom of the signup page. If you have forgotten your password, use **Forgot password?** on the sign-in page — you enter your email and receive a reset link.

> **Tip**
> The password reset response is deliberately identical whether or not an account exists, so nobody can use it to discover which email addresses are registered.

## 2. Create your workspace

The first onboarding step is **Create your workspace**. A workspace (called an _organization_ internally) is the tenant boundary for everything that follows: people, clients, projects, tasks, and messages.

You need to fill in:

- **Workspace name** — required. This is the name shown in the sidebar and top bar.
- **Workspace URL** — optional. The prefix `kept.app/` is added for you. Only lowercase letters, numbers, and hyphens are kept.
- **Timezone** — picks the day your team's workdays start and end. Options include UTC, Eastern Time, Central Time, Mountain Time, Pacific Time, London, Berlin, Karachi, India, Tokyo, and Sydney.

Choose a timezone your whole team shares. The work date, the "due today" labels, and daily-update eligibility are all calculated against it.

Press **Create workspace**.

> **Note**
> Each account belongs to exactly one workspace. If you try to create a second one, you will see "You already belong to an organization".

## 3. Invite your team

The second step is **Invite your team**. For each person, enter their **Email address** and pick a role — **Developer**, **Team Lead**, **QA**, or **Admin** — then press **Send**.

Invited people appear with their email and role so you can see who has been contacted. When you are done, choose **Continue** or **Skip for now**; you can always invite people later from Settings.

Invited people receive a single-use link that **expires in 7 days**. Opening it either welcomes them to the workspace or explains what went wrong:

- **Welcome to {workspace}** — "You've joined as {role}. Your workspace is ready." Press **Open Kept**.
- **Different account** — the invite is addressed to a different email address. Press **Sign in with correct account**.
- **Invite expired** — ask an admin to send a new one.
- **Invalid invite** — the link is invalid or has already been used.

## 4. Bring in your first project

The third step is **Bring in your first project**. You have two options:

- **Import ZIP** — upload a handover archive. KEPT reads every `.md`, `.txt`, `.docx`, and `.pdf` inside and turns it into project knowledge you can review. See [Importing a Project](./imports).
- **Create manually** — set up a project from scratch with a client, a name, some context, and an owner. See [Projects](./projects).

Press **Open Kept** if you sent invites, otherwise **Go to workspace**.

## 5. Your first day in KEPT

The minimum path to value is four steps:

1. **Create a client and a project** — Projects → **New project**. Give it a name and a client.
2. **Assign an owner** — open the project → **Assign Project**. Choose a **Primary Owner** and any **Contributors**. This controls who can see the project; it does not create tasks.
3. **Assign the work** — open the project → **Assign work**. Pick the project, the developer, a task title, a priority, and a due date.
4. **Let the developer start** — that task now appears on their **Today** screen, and on the **Weekly Plan** board for the current week.

From there the loop repeats: the developer updates the task, closes their day, and you watch progress on **Overview**.

> **Note**
> In development mode KEPT runs with a seeded demo workspace and shows persona buttons on the sign-in page (Aneeb, NajiUllah, Hassan, Suhaib, Mazar Khan, Anas). Pick a persona to explore as that role. See the [Developer Guide](./developer-guide).

**Next:** [Admin Setup](./admin-setup) — configure the workspace, roles, teams, and integrations.
