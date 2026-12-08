---
title: Client Communication
description: Record client messages in KEPT, draft grounded replies with AI, review flagged claims, and confirm commitments — always before sending.
---

# Client Communication

The **Client** tab of a project is where the conversation with the client lives, and where KEPT helps you answer them without guessing.

## The client record

At the top of the tab, a card shows:

- **Client** — the company name.
- **Contact** — the contact person's name.
- **Technical level** — **non-technical**, **moderate**, or **technical**. KEPT uses this to pitch the reply at the right altitude.

## The conversation

Every client message on the project is listed in **Conversation**, oldest first. Each entry shows:

- A badge: the client name for inbound messages, **You** for outbound.
- The channel — Email, Slack, or GitHub.
- The timestamp.

Empty, the card reads "No messages yet" with the description "Paste an email or Slack thread below. It stays on this project and can be used for AI replies."

## Recording a message

Use the **Add a client message** form on the right:

- **Direction** — **From client** or **From us**.
- **Channel** — **Email**, **Slack**, or **GitHub**.
- **Message** — paste the text. The placeholder is "Paste the client email or Slack message here...".

Press **Save message**. A toast confirms "Message saved".

> **Note**
> KEPT does not connect to your mailbox or your chat tool. Messages are pasted in and stored against the project, so they become context for replies and for the activity trail.

## Drafting a reply

Under each inbound message there is a **Draft reply** link. Press it to open the composer.

The composer has three parts: a text area, a claim review, and the send controls.

### 1. Write or generate

The text area placeholder is "Write a reply, or generate one from this thread." You can type your own reply from the start, or press **Generate reply** and let KEPT draft one.

KEPT builds the draft from the project's facts, active tasks, open commitments, recent activity, and knowledge before writing. Once a draft exists, the button becomes **Regenerate** so you can ask for another version.

> **Note**
> If the AI service is unavailable, the composer says "AI service temporarily unavailable. Please write your reply manually." and leaves you an empty box to type in. Nothing is lost.

### 2. Review the flagged claims

Each claim in the draft is labelled:

| Label | Meaning |
| --- | --- |
| **Looks fine** | The claim is informational or is supported by project evidence. |
| **Needs review** | A verifiable claim that KEPT could not find evidence for. |
| **New commitment** | The draft makes a promise. Review it before you send it. |

When any claim needs attention, a line appears: "Review flagged claims before sending."

### 3. The final check

Before you send, KEPT runs a coverage check against the client's original message. If the reply does not address everything, a warning panel appears titled **Final check before sending:** with:

- "This reply may not address all points from the client message."
- "Missing: {the points you did not cover}".
- "{n} claim(s) flagged — review before sending."

You get two choices: **Go back** to revise, or **Send anyway** to proceed.

> **Warning**
> **Send anyway** skips the check. It exists for the case where KEPT misreads the message, not as the normal path. If you use it, read the draft yourself before it goes out.

### Sending

Press **Approve & send**. The reply is recorded as an outbound message on the project, and a **Reply sent to client** event is written to the activity trail.

Press **Discard** to clear the draft and start over.

## Commitments detected in the draft

If your draft contains a promise, KEPT surfaces it in a **Commitments** panel:

- Candidate commitments are marked "Detected in draft — confirm to record" with a **Confirm** button and a remove button.
- Confirmed commitments are marked **Confirmed**.
- Press **Save {n} commitments** to record them against the project.

Underneath the panel:

> AI detects. You confirm. Commitments become trackable.

A confirmed commitment appears on the project Overview, in the **Open Commitments** card, and — once overdue — in your Inbox.

> **Note**
> KEPT deliberately under-detects. A commitment has to be a concrete promise of future action with a specific timing or outcome. "I can check that" is not a commitment. "I'll send the updated build by Friday" is. It is better to record zero commitments than to record a weak one.

## Suggested work

Managers also see a **Suggested work** panel. KEPT reads the client's message and proposes a task, with a reason.

- **Related task found** — the message may belong to work that already exists. Press **Attach client message** to link it, or **Create separate task** to start something new.
- Otherwise — press **Create task** to turn the suggestion into real work, or **Ignore** to dismiss it.

While it works you will see "Suggesting work…". Underneath:

> AI suggests. You decide. Nothing is created automatically.

## Common issues

- **No reply draft appeared.** Only inbound messages get a composer. To reply, add an outbound message with **From us**.
- **"Project not found or you don't have access."** You do not have visibility of that project. Ask a manager to assign you to it.
- **"This reply may not address all points from the client message."** Go back and add the missing points, or send anyway if the points were not real requirements.
- **A commitment was created that you did not want.** Remove it before pressing **Save {n} commitments**, or mark it met on the project afterwards.

**Next:** [Commitments & Blockers](./commitments-blockers) — keeping track of promises and what is in the way.
