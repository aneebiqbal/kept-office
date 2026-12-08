---
title: Daily Workflow
description: How a normal working day inside KEPT looks — check in, work your list, update each task, and close the day.
---

# Daily Workflow

This is what an ordinary day looks like for a developer on a software team. It takes a few minutes at the start and a couple at the end; the middle is your actual work.

## 1. Open Today

**Today** is your home screen. The greeting changes with the time of day ("Good morning", "Good afternoon", "Good evening") and the date sits underneath.

Before you check in, the page shows what is waiting for you:

- How many tasks are assigned to you.
- How many commitments are open.
- How many notifications need attention.

Press **Check In** to start your workday.

> **Note**
> On a weekend or public holiday you will see "It's a non-working day. You can still check in if you have work due today." The **Check In** button only appears if you actually have tasks.

## 2. Work your list

Under **Your Focus Today** you get every active task assigned to you for this week or earlier. The progress line shows "2/3 updated" so you always know where you stand.

Each task card shows:

- The project it belongs to.
- The task title.
- A priority badge — **Urgent** or **High**.
- A status badge — **Planned**, **Active**, **Blocked**, **Completed**, **Cancelled**, or **Needs update**.
- The due date — "Due today", "Due tomorrow", "Due Friday", or "Overdue 3d".
- Checklist progress as "1/4".
- Where it came from — **From client message** or **Imported**.

If you were given more work than is planned for this week, it appears lower down under **Planned This Week**.

## 3. Update each task

Press **Update** on a task (or **Edit today's update** if you already posted one today) to open the update sheet.

Pick one of four statuses:

| Choice | What it means | Extra fields |
| --- | --- | --- |
| **Progress** | Made headway today | **Your update** — a short note about what you got done. |
| **Blocked** | Something is in the way | **What's blocking this?**, **Waiting on**, and **Who?** |
| **No activity** | Nothing to report | **Reason** — for example "Waiting for client credentials". |
| **Completed** | This is done | **Final note** — anything worth recording before closing it out. |

When you choose **Blocked**, the **Waiting on** dropdown offers **Client**, **Admin**, **Team Member**, **External Service**, or **Other**. If you pick **Team Member**, you must also select who you are waiting on.

You can also **Attach a file (optional)** to the update — useful for a screenshot of a bug or a log excerpt.

Press **Save update** when you are done.

> **Note**
> You get **one update per task per day**. If you try to post a second one, KEPT says "This task already has an update for today". Use **Edit today's update** instead — edits are recorded, and the history stays visible on the task.

### What each choice does

- **Progress** marks the task as started and moves it to **In progress**.
- **Blocked** creates a trackable blocker with the note and who you are waiting on. The task status becomes **Blocked** and the blocker appears on the project and in the Inbox.
- **No activity** is an honest answer, not a failure. It still satisfies the day-close requirement — but it requires a reason.
- **Completed** marks the task done, resolves any open blocker, and records the completion time.

### Validation

KEPT will not save an update that is missing required information:

- "Please select a status."
- "Please add a short reason for no activity."
- "Add a blocker note before saving."
- "Choose who you're waiting on."
- "Select the team member you're waiting on."

## 4. Take a break

While you are checked in, the sidebar footer shows two controls:

- **Break** — starts a break timer. The footer then shows "On break · 5m" with an **End break** button. Only one break can run at a time.
- **Check out** — ends your day for now. It is only available once your day is closed.

## 5. Close your day

The **Close Day** card in the right column of Today tracks your progress:

- "All tasks accounted for. You're ready to close." — press **Close Day**.
- "2 task(s) still need updates" — the button is disabled and shows "2 updates remaining".

**Close Day** is the accountability mechanism. It succeeds only when every task that needs a daily update has one for today.

> **Warning**
> If you try to close while something is missing, KEPT refuses with: "Cannot close day. 2 tasks still need an update." A banner on the page also lists which tasks are outstanding: "You can't check out yet. Still needs an update:".

Which tasks count? Any task assigned to you that requires a daily update and is planned for this week or earlier, excluding anything already completed, cancelled, or still **Planned**. Future-week work does not block you.

## 6. Check out

After the day is closed, press **Check Out**. The card changes to "Day complete" and shows your check-in and check-out times.

If you press **Sign out** with the day still open, KEPT asks first: "Your day isn't closed yet". You can choose **Go back** or **Sign out anyway**.

## Unclosed days

If you forgot to close a day, Today shows a warning banner: "Your previous workdays weren't closed." with a **Resolve and continue** button. A manager can also resolve it on your behalf from the People page.

> **Tip**
> Closing your day is the single highest-value thing you do in KEPT. It takes a few seconds and it is what makes the Overview page trustworthy for everyone else.

## Where to look next

- **This Week** — everything planned for the current week, grouped by project, with a completion count.
- **Inbox** — client messages that need a reply, open commitments, active blockers, and tasks that need an update.
- **Projects** — the projects you are assigned to, with the latest activity on each.

**Next:** [Projects](./projects) — how work is organised, owned, and assigned.
