---
title: People
description: The People page in KEPT — team operating status, individual work records, roles, and deactivation.
---

# People

The People page is an operating status board, not an org chart. It answers one question: who is moving, who is blocked, and who has gone quiet.

## The team table

"Team operating status — exceptions first." The table has these columns:

| Column | What it shows |
| --- | --- |
| **Person** | Name and role. |
| **Check-in** | **Out**, **Closed**, the check-in time (for example "9:15 AM"), or **Not in**. |
| **Active** | "2/3 updated" for their active tasks, or "No tasks". |
| **Planned This Week** | How many tasks they have planned. |
| **Blocked** | Number of blockers, or "—". |
| **Last Update** | Their latest update, truncated, or "—". |

Press **View** on a row to open that person's record.

> **Note**
> **Business development** and **QA** roles do not get the People page. Everyone else does.

## A person's record

Open a person to see their full picture.

### Header

Their name, their role, and whether they are "checked in today" or "not checked in yet". Managers get an **Assign Work** button that opens the assignment sheet with that person pre-selected.

### Role & Status

People managers can change the person's role with the **Change role** dropdown and press **Update**. All eight roles are available — **Owner**, **CEO**, **Admin**, **Manager**, **Team Lead**, **Developer**, **QA**, and **Business Development** — but the **Owner** option is only offered to owners.

The row also shows the person's current status: **Active** or **Deactivated**. Press **Deactivate** to deactivate, or **Reactivate** to bring them back.

### Execution

A summary strip with **Active**, **Moving**, **Blocked**, **In QA**, and — only when relevant — **Need update**. A footnote shows "Last activity: {time}" or the execution state.

### Tasks

Every task assigned to this person, with the project name, the due date, and the execution state. Empty: "No tasks assigned."

### Projects

The projects this person is on. Owners are badged **Active** and contributors **Planned**. Empty: "Not assigned to any project."

### Open blockers

Every unresolved blocker this person raised, with the time it was opened. Empty: "No open blockers."

### Open commitments

Every open commitment this person owns, with its due date. Empty: "No open commitments."

## Changing a role

Press **Change role**, pick the new role, and press **Update**. The change is recorded in the activity log as **Role changed**.

Two restrictions apply:

- The last active owner cannot be demoted. If you try, KEPT says "Cannot demote the last owner. Assign another owner first."
- Only an owner can assign the Owner role. If you try, KEPT says "Only owners can assign owner role".

## Deactivating someone

Press **Deactivate**. A review sheet opens with the title "Deactivate {name}" and the description "Review active work before deactivating."

It shows four counts: **Active tasks**, **Project assignments**, **Open commitments**, and **QA assigned**, followed by the task and project lists.

- If there is active work, KEPT warns "Active work detected" and asks you to reassign or resolve it first.
- If there is none, it confirms "No active work".

Press **Confirm deactivation** to proceed, or **Deactivate anyway** if you have decided to proceed regardless.

Deactivation removes the person from the workspace but keeps their history. Their past updates and events stay attached to the work.

> **Tip**
> Deactivate rather than delete. A deactivated person's audit trail is still valuable when a client asks what happened last quarter.

## Common issues

- **A new team member is not on the People page.** They have to accept their invite first. Pending invites appear under **Pending** on the Settings page.
- **I cannot change someone's role.** Only owners, admins, and managers can, and the Owner role can only be assigned by an owner.
- **Someone's check-in says "Not in" but they are working.** They have not pressed **Check In** on their Today screen.

**Next:** [Importing a Project](./imports) — bring existing project context into KEPT.
