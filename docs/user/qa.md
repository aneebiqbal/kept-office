---
title: QA
description: The QA workflow in KEPT — send work for testing, track what is in progress, request changes, and pass or fail.
---

# QA

When a task is ready, it can be handed to a QA engineer as a separate QA task. The QA dashboard is where that work is picked up and tracked.

## The QA dashboard

The nav item is labelled **QA**; the page heading is **Q/A**. It has four stat tiles:

- **Needs QA**
- **In Progress**
- **Changes Requested**
- **Passed**

Below them are three sections:

- **Needs QA (n)** — work that has not been started.
- **In Progress (n)** — testing underway.
- **Changes Requested** — work sent back.

Passed work is counted but has no section of its own.

Each card shows:

- "{project} · From {creator}" — and for leads, "· QA: {assignee}".
- The QA message — what is being asked.
- "Reason not started: {reason}" if a reason was logged, or the italic note "QA has not started yet — no reason logged".
- "Due {date}" when there is a deadline.
- "Started {date}" for work already in progress.

A badge on the card shows its state: **Start QA**, **Testing**, or **Changes Requested**. Each card links to the source task.

Empty, the page says "Nothing to test" with the explanation "When someone sends work to QA, it will appear here."

> **Note**
> The description changes with your role. A QA engineer sees "Your QA assignments — test, review, pass or request changes." A lead sees "All QA assignments — track progress, see who is testing what."

## Sending work to QA

Open the task and press **Send to QA**. You choose:

- Who the QA engineer is.
- The message — what should be tested and what "done" looks like.
- Optionally a deadline.

The source task's status changes to **Submitted**, and the QA task starts as **pending**.

Two rules apply:

- You cannot assign QA to yourself.
- The QA assignee must hold one of these roles: QA, Owner, CEO, Admin, Manager, or Team Lead.

You also cannot send the same task to the same person twice while the first QA task is still pending or in progress. KEPT will say the work is already assigned.

## QA task states

| Status | Meaning |
| --- | --- |
| **pending** | Not started. |
| **in_progress** | Testing underway. |
| **changes_requested** | Sent back to the developer. |
| **passed** | Approved. |
| **cancelled** | No longer needed. |

Transitions:

- **Start QA** moves a task to **in_progress** and records when testing started.
- **Changes Requested** requires a note explaining what needs to change. The source task moves to **Changes requested**.
- **Passed** closes the QA task and completes the source task.
- A resubmission after changes are made returns the task to **in_progress**.

## QA and the daily loop

While a task is in QA it is no longer the developer's active work, so it stops blocking their day close. When changes are requested, it becomes active work again and it returns to the **Needs update** queue if no update is posted.

## Common issues

- **The task does not appear on the QA dashboard.** It may have been sent to a different QA engineer, or it may already be in progress.
- **"You cannot assign QA to yourself."** Pick a different engineer.
- **I cannot request changes without a note.** The change request requires a note explaining what failed.
- **The source task shows as "Submitted" and I cannot update it.** That is correct — it is the QA engineer's turn.

**Next:** [Integrations](./integrations) — bringing GitHub evidence into the project record.
