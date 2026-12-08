---
title: Tasks & Daily Updates
description: Work a single task in KEPT — acknowledge, update, check off items, attach files, send to QA, and close it out.
---

# Tasks & Daily Updates

A task is one piece of owned work: a title, an owner, a project, a due date, and a daily accountability trail.

## Where tasks come from

- **Assign work** — a manager assigns a task directly from a project, the Overview page, the Weekly Plan, or a person's page.
- **Weekly Plan** — tasks added to a person's board and published with the week.
- **A client message** — KEPT can suggest work from an inbound message; a manager creates it manually.
- **An import** — suggested only. Imported work never becomes a task automatically.

Tasks carry a source badge so you always know where one came from: **From client message**, **Weekly plan**, or **Imported**.

## Task status and execution state

KEPT keeps two vocabularies, and it is worth knowing both.

**Canonical status** — what the task is:

| Status | Meaning |
| --- | --- |
| Planned | Assigned but not started. It becomes active when its week arrives. |
| Active | In flight. |
| Blocked | Waiting on something or someone. |
| Completed | Done. |
| Cancelled | Dropped. |
| Needs update | Active but with no recent update. |

**Execution state** — how far it actually got, derived from the task's history:

**Not started** → **Seen** → **Acknowledged** → **Started** → **In progress** → **Blocked** → **Submitted** → **In QA** → **Changes requested** → **Completed**.

A task that has gone more than 24 hours without an update is shown as **Needs update**.

## The task page

Open any task to see the full picture. The header shows the project, the title, the status badge, the priority badge (**Urgent** or **High**), the assignee, the due date, and who created it.

### Acknowledgement

If a task needs you to confirm you have seen it, a **Acknowledge Task** button appears. After you press it, the button becomes "Acknowledged {date}".

> **Tip**
> Acknowledging is cheap and it clears the "Unseen" queue for your lead. If a task has been assigned for more than four hours without an acknowledgement, it escalates.

### Actions

| Button | What it does | Who can use it |
| --- | --- | --- |
| **Update** | Post today's daily update. | The assignee. |
| **Updated today** | Shows an update already exists for today. | The assignee. |
| **Reassign** | Move the task to someone else. | Managers. |
| **Complete** | Mark the task done. | Managers and the assignee. |
| **Cancel** | Drop the task. | Managers. |
| **Reopen** | Bring a completed task back. | Managers. |
| **Send to QA** | Hand the task to a QA engineer. | Managers, team leads, and the assignee. |

### Checklist

Tasks can carry a checklist. Tick items off as you go; the progress is shown as "2/4" on the task card across KEPT.

### Attachments

Press **Upload** in the **Attachments** section to attach a file to the task. You can also attach a file directly from the daily update sheet. Files are stored outside the database and are downloaded through the app, so a link cannot be shared outside your workspace.

> **Note**
> Only the person who uploaded an attachment, or a manager, can delete it.

### Context panels

Three panels give the task its context:

- **Recent updates** — every daily update on the task, in order.
- **Related client messages** — the client conversations this task came from.
- **Relevant project context** — the knowledge items, project facts, and links attached to the task, tagged **Knowledge**, **PR**, or **Link**.

Below them, **Activity** shows the task's audit trail.

## Priorities

| Priority | When to use it |
| --- | --- |
| Normal | The default. |
| High | Important, but not on fire. |
| Urgent | Late, client-visible, or blocking someone else. |

Urgent tasks that nobody has seen within 30 minutes of assignment, and high-priority tasks nobody has acknowledged, both escalate automatically.

## Due dates and overdue work

A task is overdue when its due date has passed and it is neither completed nor cancelled. Overdue tasks are surfaced on the Overview page under **Needs Attention**, and on your own Today list as "Overdue 3d".

## The daily update rule

This is the part worth internalising:

> One update per task per day, and every active task that requires a daily update needs one before the day can be closed.

That is the whole accountability model. It is enforced by the application, not by a reminder email.

The update sheet has four choices — **Progress**, **Blocked**, **No activity**, **Completed** — with the fields and validation rules described in [Daily Workflow](./daily-workflow).

### Editing an update

You can edit today's update as many times as you need. Edits are recorded separately from the original, so the history shows that something changed. If a task is already blocked and you post a **Progress** update, the blocker is resolved and the task returns to **Active**.

### Completing a task with open items

When you mark a task **Completed** while a blocker is still open or a commitment is still outstanding, KEPT warns you:

- "This task still has open items" — "An open blocker hasn't been resolved."
- "There's an outstanding commitment tied to this work."

You can still complete it. The warning exists so the decision is deliberate.

## Common issues

- **"This task already has an update for today"** — you already posted one. Use **Edit today's update**.
- **"You can only update your own tasks"** — non-managers can only update tasks assigned to them. Ask a manager to reassign the task.
- **The task is not on my Today screen** — check the **Planned This Week** section, or that the task is not still **Planned** for a future week. Tasks activate when their week begins.
- **The task has disappeared from the project** — check whether it was archived as an imported task, or cancelled.

**Next:** [Weekly Plan](./weekly-plan) — planning a week of ownership before it starts.
