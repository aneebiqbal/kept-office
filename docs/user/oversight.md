---
title: Oversight & Escalations
description: How KEPT surfaces exceptions, escalates stalled work, and shows managers the whole team without asking for status.
---

# Oversight & Escalations

KEPT's oversight model is exception-first. Nobody has to report status, because the system knows it. Escalations are computed by rules, not by a model, so the same situation always produces the same signal.

## The Overview page

**Overview** is the manager's view of the whole workspace. It opens with the date and two buttons: **Assign Work** and **Weekly Plan**.

### Execution at a glance

Seven counters across the top:

- **Active**
- **Moving**
- **Not started**
- **Blocked**
- **In QA**
- **Need update** — only shown when the count is above zero.
- **Overdue** — only shown when the count is above zero.

### Daily Brief

An AI-generated summary of the day's execution. Press **Generate brief** to create it and **Refresh** to regenerate it.

### The sections

- **Needs Attention (n)** — the exceptions, ranked. A "Show more" control appears when there are more than ten.
- **Active Work (n)** — tasks in progress. Empty: "No tasks currently in progress."
- **Assigned, Not Started (n)** — tasks nobody has touched.
- **Submitted / In QA (n)** — work with QA.
- **Team** — each active person with their counters and current focus. Empty: "No active people."
- **Tasks (n)** — the full filtered list.
- **Recent Activity** — the latest events. Empty: "No recent activity."
- **Commitments** — open commitments. Empty: "No open commitments."
- **Escalation Center** — the escalations list.

### Filters

The right column has filter chips: **All**, **Attention**, **In Progress**, **Blocked**, **QA**, and **Overdue**. Below them is a person selector, defaulting to **All people**, and a **Show more (n remaining)** button.

## Execution states

Every task on the Overview page is shown in one of these states, derived from its history rather than a manual field:

**Not started** → **Seen** → **Acknowledged** → **Started** → **In progress** → **Blocked** → **Submitted** → **In QA** → **Changes requested** → **Completed** → **Needs update**.

## The Escalation Center

The Escalation Center lists work that has stalled. Each item has a level badge and two buttons: **Escalate** (raise the level manually) and **Open** (go to the task).

Levels, from lowest to highest: **Reminder**, **Attention**, **Urgent**, **Critical**. Filter chips let you isolate one level, and a **Trend:** label shows the recent direction for each item.

Empty, it says "No escalations. Everything is on track."

## How escalation works

Escalation is deterministic. The first rule that matches a task decides its level.

### Critical

| Situation | Detail |
| --- | --- |
| Urgent task overdue with no recent update | "Urgent task overdue {h}h with no recent update" |
| Overdue by more than 24 hours (any priority but low) | "Overdue {h}h — commitment at risk" |
| Blocker open for more than 48 hours | "Blocked for {h}h" |

### Urgent

| Situation | Detail |
| --- | --- |
| Overdue, not blocked, with no recent update | Overdue by more than 6 hours |
| Due within 2 hours and not started | Not started as the deadline approaches |
| Changes requested in QA with no update for 24 hours | QA changes still pending |

### Attention

| Situation | Detail |
| --- | --- |
| Due in 2 to 12 hours and not started | Not started, deadline approaching |
| High or urgent priority with no update for 5 hours during working hours | Work is moving but going quiet |
| Seen but not acknowledged after 4 hours, where acknowledgement is required | Not acknowledged |

### Reminder

| Situation | Detail |
| --- | --- |
| Assigned for more than 2 hours and never opened | "Not seen for {h}h" |
| Started, then quiet for 4 hours during working hours | "On track" is the fallback for everything else |

Critical and Urgent items notify the assignee, the team lead, and the admin. Attention items notify the assignee and the team lead. Reminders notify the assignee only.

> **Note**
> Working hours are 09:00–18:00 and weekends are excluded, so a quiet Friday afternoon does not generate escalations.

## The developer warning banner

When your own work escalates, a banner appears at the top of your **Today** screen with the level (**Critical**, **Urgent**, **Needs Attention**, or **Reminder**) and a matching action: **Open Task Now**, **Update Now**, **Open Task**, or **View Task**. You can dismiss it with the **Dismiss** button.

## My Team

The **My Team** page is the team lead's scoped version of Overview. It shows:

- A **Team Execution** strip: **Active**, **Moving**, **Blocked**, **In QA**, and **Need update**.
- **Needs Attention (n)** for that team.
- Each team as a heading, with member rows showing check-in state, counters, current focus, and last activity.

If you are not the lead of any team, the page says "No team assigned" and tells you an admin needs to assign you to a team.

## Common issues

- **The Overview page does not show a project I expect.** Overview is workspace-wide for owners, CEOs, admins, and managers. Team leads see their own scope on **My Team** instead.
- **An escalation says "On track" but the level is Critical.** The level badge and the detail text come from different rules; the detail explains the specific rule that fired.
- **Too many escalations.** Escalations are driven by updates. Posting a daily update clears the stale conditions immediately.

**Next:** [Reporting](./reporting) — the numbers available across KEPT.
