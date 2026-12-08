---
title: Project Knowledge
description: What KEPT knows about a project — imported facts, decisions, history, and context — and how it is used.
---

# Project Knowledge

Knowledge is everything KEPT knows about a project that is not a task. It is the material the AI uses to write accurate replies, and the reference the team uses instead of asking around.

> **Context only — it never becomes work on its own.

## Where knowledge lives

Open a project and choose the **Knowledge** tab. The page has two parts.

### Project facts

Discrete facts about the project — the stack it uses, where it is deployed, how the client is structured. Each fact shows its type and where it came from, for example "context · import".

Facts come from two places:

- The **Context** step of the New Project wizard, where you add facts by hand.
- An **import**, where KEPT extracts them from your documents.

### Topic sections

Knowledge entries are grouped by topic and sorted alphabetically. Each section shows the topic name and how many entries it contains. Each entry shows the file it came from and its content.

The topics KEPT uses are:

| Topic | What it holds |
| --- | --- |
| Overview | High-level orientation. |
| Architecture | How the system is built. |
| Client History | Prior conversations and requests. |
| Decisions | Choices that were made and why. |
| Completed Work | What has already shipped. |
| PR History | Pull requests and their outcomes. |
| Requirements | What the client asked for. |
| QA | Testing history and known issues. |
| Deployment | Environments, releases, and how shipping works. |
| Historical Blockers | Blockers raised in the past. |
| Historical Commitments | Promises made in the past. |
| Pending Work Mentioned | Work implied by the documents but never agreed. |
| Milestones | Dates and checkpoints. |
| Meetings | Notes and decisions from meetings. |
| Risks | Known risks and mitigations. |
| Known Issues | Bugs and defects. |
| Technical Context | Setup, tooling, and stack details. |
| Next Steps | What was planned to happen next. |
| Useful URLs | Links to specs, dashboards, and repositories. |
| Repositories | Repository names and locations. |
| Environments | Environment names and purposes. |
| Notes | Anything that did not fit a more specific topic. |

If a project has no knowledge and no facts, the empty state reads "No imported knowledge yet" with the hint "Upload a project ZIP from Imports and everything Kept learns lands here."

## How knowledge is used

Knowledge is not decoration. It is context for two things.

### AI client replies

When you draft a reply from the project's **Client** tab, KEPT assembles the project facts, active tasks, open commitments, recent activity, and knowledge before asking the model to write. That is why good knowledge produces good replies, and why an empty project produces generic ones.

### Task context

Task pages show a **Relevant project context** panel linking back to the knowledge entries attached to that task.

> **Tip**
> If KEPT keeps giving you vague answers about a project, the fix is almost always to add facts and decisions to the Knowledge tab rather than to rewrite your prompts.

## Adding knowledge by hand

Facts can be added from the **Context** step of the New Project wizard. For everything else, the supported route is an import — see [Importing a Project](./imports).

> **Note**
> Knowledge entries are read-only in the UI. There is no edit, delete, or status control on the Knowledge tab today. To refresh what KEPT knows, run a new import.

## Reading tips

- Entries are truncated for display; long content is cut off with an ellipsis.
- The **Historical Blockers** and **Historical Commitments** topics are genuinely useful when a client asks "have we been here before?".
- **Pending Work Mentioned** is a prompt for you, not a task list. Review it during planning, then create tasks deliberately.

## Common issues

- **The Knowledge tab is empty after an import.** Check the import's status on the Imports page. If it failed, the extraction did not run.
- **Knowledge looks out of date.** There is no refresh control on the tab. Re-import the source documents.
- **AI replies ignore the facts.** Check that the facts are on the project's Knowledge tab and not only on a task. Reply drafting reads project-level facts first.

**Next:** [Client Communication](./client-communication) — using that knowledge to answer clients.
