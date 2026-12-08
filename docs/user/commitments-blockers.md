---
title: Commitments & Blockers
description: Track promises made to clients and the things that are in the way, in KEPT.
---

# Commitments & Blockers

Two small objects carry most of the risk in a delivery: a promise you made, and a reason you cannot move. KEPT tracks both explicitly.

## Commitments

A commitment is a concrete promise of future action with a specific timing or outcome — something the client could hold you to.

### States

| Status | Meaning |
| --- | --- |
| **Open** | Made, not yet delivered. |
| **Met** | Delivered. |
| **Missed** | The date passed without delivery. |
| **Withdrawn** | Taken back deliberately. |

### Where commitments appear

- **Project → Overview → Open commitments** — every open commitment with its due date.
- **Today → Open Commitments** — your own commitments.
- **Inbox** — overdue commitments, under the **Commitment** badge.
- **A person's record** — the open commitments they own.
- **Client tab → Commitments panel** — commitments detected in a draft reply.

### Creating a commitment

Commitments are created in two ways, and both require a human:

- **Confirming a detected commitment.** When you draft a reply, KEPT may spot a promise. You press **Confirm**, then **Save {n} commitments**.
- **Manually.** Commitments are recorded from a client message, and the source message is linked.

Either way, a commitment is only recorded once you have confirmed it.

> **Note**
> "AI never owns canonical state." A detected commitment is a proposal. Until you confirm it, it does not exist as a commitment.

### Keeping commitments current

When the work behind a commitment is delivered, mark it met. The change is written to the activity trail as **Commitment met**, and it disappears from the open list and from the Inbox.

### What is not a commitment

KEPT deliberately does not record:

- Conditionals — "if the API is stable, we'll release".
- Statements of fact — "we use Postgres 15".
- General intention — "I can check that."
- Instructions to the client.

> **Tip**
> If you are not sure whether something counts, ask: would removing this sentence still make it look like a promise? If yes, it is not a commitment, and recording it would create noise.

## Blockers

A blocker is a recorded reason why work is not moving. It is not a comment — it is tracked, dated, and visible to everyone with access to the project.

### States

| Status | Meaning |
| --- | --- |
| **Active** | Still in the way. |
| **Resolved** | Cleared. |

### What a blocker records

When you post a **Blocked** daily update, KEPT captures:

- **What's blocking this?** — the description.
- **Waiting on** — **Client**, **Admin**, **Team Member**, **External Service**, or **Other**.
- **Who?** — the specific person, when you are waiting on a team member.

A description is required. If you leave it blank, KEPT records "No details provided" and asks you to add a note before saving.

### Where blockers appear

- **Task card and task page** — the blocker text and who you are waiting on.
- **Project → Overview → Blockers** — every active blocker with "Waiting on {name}".
- **Today** — a blocked task shows the **Blocked** status badge.
- **Inbox** — the person who raised it sees it under the **Blocker** badge.
- **Overview → Needs Attention** — for managers.
- **A person's record → Open blockers.**

### Resolving a blocker

A blocker closes when:

- The task is **Completed**.
- The task is **Cancelled**.
- You post a **Progress** update on the blocked task — the task returns to **Active** and the blocker is resolved.

> **Note**
> A blocker that is open for more than 48 hours escalates to **Critical** for the assignee, the team lead, and the admin. That is why the "Waiting on" field matters: it tells the escalation engine who to chase.

## Why these two objects matter

Commitments answer "what did we promise?" and blockers answer "why is it not moving?". Together they are the difference between a status update and an account of reality — and they are the evidence behind every client reply KEPT drafts.

## Common issues

- **A commitment is overdue and I cannot find it.** Open commitments live on the project Overview, not on the task. Check there.
- **The blocker on a task will not go away.** Post a **Progress** update, or complete the task. Those are the only two ways it closes.
- **"Choose who you're waiting on."** You selected **Team Member** under **Waiting on** but did not pick a person.
- **I want to record a commitment that is not in a draft.** Commitments are confirmed from the Client tab's reply composer. To record one without a reply, add it to a reply draft and confirm it there.

**Next:** [QA](./qa) — handing finished work over for testing.
