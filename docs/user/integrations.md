---
title: Integrations
description: Connect GitHub to KEPT so pull requests and commits appear as evidence on your projects.
---

# Integrations

KEPT has one integration: **GitHub**. It turns repository activity into evidence on the projects it belongs to.

## What the GitHub connection does

The Settings page puts it plainly:

> GitHub activity is matched to projects automatically and shown as evidence on each project's Overview and Activity tabs. It is not used for productivity tracking.

KEPT does not read your source code, does not measure how much you commit, and does not use GitHub activity to score people. It records events that already happened and puts them on the timeline next to the work they relate to.

## What gets recorded

| GitHub event | What KEPT shows |
| --- | --- |
| Pull request opened | **PR opened** — with the PR number, title, URL, branch, and author. |
| Pull request merged | **PR merged** — with the PR number, title, URL, and author. |
| Push to a branch | **Commits pushed** — with the branch, the commit count, and up to five commit messages. |

These appear in the project's **Activity** tab and feed the "recent evidence" that KEPT uses when it drafts client replies.

## How events are matched to projects

KEPT matches a repository to a project by looking for the repository name inside that project's facts. If a project has a fact such as "Deployed from github.com/acme/mythos", pull requests on the `mythos` repository are attached to that project.

If no project matches, the event is still recorded but it is not attached to a project, and it will not appear on any project timeline.

> **Tip**
> Add the repository name to a project fact during the **Context** step when you create the project, or include it in your handover documents. Without it, GitHub events will not attach.

## Requirements

Three server-side values must be configured:

- `GITHUB_APP_ID` — the GitHub App identifier.
- `GITHUB_PRIVATE_KEY` — the App's private key.
- `GITHUB_WEBHOOK_SECRET` — the shared secret used to verify incoming webhooks.

When they are set, the **GitHub** row on the **Service Status** card in Settings reports **Connected** with the detail "App configured". When they are not, it reports **Not configured**.

## Webhook security

Every incoming webhook is verified with an HMAC SHA-256 signature using `GITHUB_WEBHOOK_SECRET`, and the comparison is timing-safe. A request with a missing secret or an invalid signature is rejected and is never processed.

Each delivery also carries a unique delivery ID. KEPT records it, so a redelivered webhook is recognised and not counted twice.

Each repository is matched to exactly one Kept project by its facts, and the event is written only within that project's organisation. If a repository matches no project, or matches projects in more than one organisation, the event is ignored rather than attributed to the wrong workspace.

> **Warning**
> `GITHUB_WEBHOOK_SECRET` is required. If it is empty the endpoint rejects every request. Always set the secret in any environment that receives real webhooks.

## What it does not do

- It does not post comments on pull requests.
- It does not create tasks from pull requests.
- It does not link branches to tasks automatically.
- It does not report on individual commit volume.

## Common issues

- **No GitHub events on my project.** Check that the repository name appears in a project fact, and that the webhook is configured for the right repositories.
- **The GitHub row says "Not configured".** The three `GITHUB_*` values are missing from the environment.
- **Events are duplicated.** They should not be — KEPT de-duplicates by delivery ID. If you see duplicates, check that only one webhook URL is registered with GitHub.

**Next:** [Oversight & Escalations](./oversight) — how KEPT surfaces what needs attention.
