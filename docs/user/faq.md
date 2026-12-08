---
title: FAQ & Troubleshooting
description: Common problems in KEPT — error messages, validation rules, permission limits, and how to resolve each one.
---

# FAQ & Troubleshooting

The errors, validation rules, and permission limits that actually exist in KEPT, and what to do about each.

## Account and access

### "You already belong to an organization"

Each account belongs to exactly one workspace. Sign in with the account that owns the workspace, or ask an administrator to invite your other email address.

### "This workspace URL is already taken"

The **Workspace URL** is unique. Choose a different slug, or leave the field empty during onboarding and set it later.

### "An account with this email already exists"

Use **Sign in** instead, or reset the password from **Forgot password?** The reset response is the same whether or not the account exists.

### "Password must be at least 8 characters"

Shorten the password or lengthen it — the minimum is 8 characters.

### "This invite is for a different email address"

The invite was sent to another address. Sign in with the account that matches the invitation, or ask an admin to send the invite to your address.

### "This invite has expired" / "This invite link is invalid or has already been used."

Invites expire 7 days after they are sent and are single-use. Ask an admin to send a new one from **Settings → Members → Invite Member**.

### "Cannot demote the last owner" / "Cannot deactivate the last owner"

Your workspace needs at least one active owner. Assign another owner first, then change or deactivate this one.

### "Only owners can assign owner role"

Only a person with the Owner role can grant Owner. Ask an owner to make the change.

### "Forbidden: Admin only"

The action is restricted to owners, CEOs, admins, and managers. Two known cases: creating a project and uploading an import.

## Workday and daily updates

### "Cannot close day. 2 tasks still need an update."

Every active task that requires a daily update needs an update for today before the day can close. The Today page lists which ones: "You can't check out yet. Still needs an update:".

Tasks that do not block you: completed tasks, cancelled tasks, tasks still **Planned**, and tasks planned for a future week.

### "You must close your day before checking out. 2 task(s) still need updates."

The order is fixed: close the day first, then check out. The **Close Day** card on Today handles the first step.

### "This task already has an update for today"

One update per task per day. Use **Edit today's update** instead of **Update**.

### "Your previous workdays weren't closed."

A day was left open. Press **Resolve and continue** to clear it, or ask a manager to resolve it for you.

### "It's a non-working day."

Today is a weekend. You can still check in if you have work due today, otherwise wait for the next working day.

### "You can only update your own tasks"

Only managers can update anyone's task. Ask a manager to reassign the task to you.

## Validation messages on the update sheet

| Message | Cause |
| --- | --- |
| "Please select a status." | No status chosen. |
| "Please add a short reason for no activity." | **No activity** needs a **Reason**. |
| "Add a blocker note before saving." | **Blocked** needs a note in **What's blocking this?** |
| "Choose who you're waiting on." | **Waiting on** was left unset. |
| "Select the team member you're waiting on." | **Waiting on** is **Team Member** but no person was selected. |

## Tasks and work

### The task is not on my Today screen

Check three things: it may be in **Planned This Week** rather than **Your Focus Today**; it may still be **Planned** for a future week; or it may be assigned to someone else.

### I cannot see a project

Project visibility is scoped. Developers and QA see only projects they are assigned to or own a task on. Team leads see their own plus their teams'. Managers and above see everything. Ask an admin to assign you.

### "Assignee not found" / "Project not found"

The task was created against a person or project that is no longer active in your workspace. Recreate it with a current assignee.

### Imported tasks appeared that I do not recognise

Older imports created tasks automatically. Open the project → Overview → **Review imported work** and press **Archive {n} imported tasks**. Knowledge is not affected.

## Weekly Plan

### The team cannot see the tasks I added

The week is still a **Draft**. Press **Publish Week**.

### "Copy last week" copied nothing

Every task from last week was completed or cancelled. Only unfinished work is carried forward.

### "Could not publish week"

Publishing failed. Check **Service Status** in Settings and try again.

## Projects and imports

### "File too large (max 50MB)"

Imports accept up to 50 MB. Split the archive or remove build output before uploading.

### "Upload a .zip, .md, or .txt file"

Only `.zip`, `.md`, `.txt`, and `.markdown` are accepted at upload.

### "Could not read any documents in that file. Upload a ZIP that contains .md, .txt, .docx, or .pdf files."

The archive had no readable documents. Images and other binary files alone are not enough.

### "No document text was recovered."

Nothing was extracted. Confirm the archive contains readable documents and re-upload.

### Some files show as "Skipped"

Skipped files are listed in the import manifest. Binary and unsupported formats are skipped, and the rest of the import still proceeds.

### The project was created but has no tasks

That is by design. "Imports create knowledge, not work." Use **Add Task** on the project.

## AI features

### "AI service temporarily unavailable. Please write your reply manually."

The AI provider did not respond, or is not configured. You can still write the reply by hand in the composer. Check **Service Status → AI** in Settings.

### "Could not generate suggestions" / "Could not load suggestions"

The AI call failed. Check the **AI** row on the Service Status card, and confirm the provider badge says **configured**.

### "Could not generate the reply. You can still write it manually."

The draft could not be produced. Type the reply manually; nothing else is affected.

### "This reply may not address all points from the client message."

The coverage check found gaps. Go back and add the missing points, or press **Send anyway** if they were not real requirements.

### A claim is flagged as "Needs review"

KEPT could not find evidence for a verifiable claim in the project record. Either add the supporting fact to the project, or remove the claim from the reply before sending.

### "AI detects" commitments keep appearing

KEPT only suggests, and only when the draft contains a concrete promise. Remove the candidate with the remove button before saving, or leave the panel alone — nothing is recorded unless you press **Save {n} commitments**.

## Integrations

### No GitHub events appear on my project

The repository name has to appear inside a project fact for the match to work. Add the repository to a project fact and confirm the webhook is configured.

### The GitHub row says "Not configured"

`GITHUB_APP_ID`, `GITHUB_PRIVATE_KEY`, or `GITHUB_WEBHOOK_SECRET` is missing from the environment.

### "Invalid signature" on a webhook delivery

The delivery was not signed with the shared secret, or the secret changed without being updated on the GitHub side.

## Attachments and storage

### "Storage not configured — set NEON_STORAGE_URL in your deployment environment"

Object storage is not configured, so files cannot be downloaded. Uploads may still record metadata without storing bytes.

### An upload failed

Check the file size and the Service Status card. The storage key includes a timestamp, so repeated uploads of the same filename do not overwrite each other.

## General

### The page is blank instead of showing an error

Some project pages return an empty response when you do not have access to the project, rather than a 404. If a project you expect is blank, you probably do not have visibility of it.

### "Page not found"

The route does not exist or is restricted to other roles. **People** is not available to QA or business development roles. **Overview**, **My Team**, **Weekly Plan**, and **People** are not available to developers. **This Week** is available to developers, QA, team leads, and business development.

### The page looks out of date

The app refreshes automatically every 45 seconds and when you return to the tab. The top bar shows "Refreshing…", "Updated just now", or "Updated {n}s ago". Use the browser's reload if you need to force it.

### How do I get to a page quickly?

Press `⌘K` (or `Ctrl+K`) for the command palette. Type to filter, then press `↵` to open. It includes **Create project**, every page you can reach, and the theme options.

### How do I change the theme?

**Settings → Appearance → Theme**, or the command palette. The options are **System**, **Light**, and **Dark**.

### How do I sign out?

Use the **Sign out** button in the sidebar footer. If your day is still open, KEPT warns you first and offers **Go back** or **Sign out anyway**.

**Next:** [Developer Guide](./developer-guide) — running KEPT locally, configuration, and the API surface.
