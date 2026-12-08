---
title: Importing a Project
description: Upload a project handover ZIP to KEPT and turn it into project knowledge, facts, and a reviewable project — with no automatic work created.
---

# Importing a Project

Importing is how you bring an existing project's context into KEPT. It is the fastest way to get a project to a usable state without typing everything by hand.

## What an import does — and does not do

> **Imports create knowledge, not work.**

Approving an import creates a context-rich project with **zero** tasks, blockers, or commitments. Any work mentioned in the source documents appears as a suggestion for you to review. Nothing is assigned until you say so.

## Uploading a file

Go to **Projects → Import ZIP**, or open **Imports** directly. Managers only.

The form has two fields:

- **ZIP or markdown file** — accepts `.zip`, `.md`, `.txt`, and `.markdown`. Maximum 50 MB.
- **Client (optional)** — pick the client this project belongs to, or leave it and set it during review.

Press **Upload and process**.

KEPT unzips the archive, reads every `.md`, `.txt`, `.docx`, and `.pdf` inside, redacts anything that looks like a secret, and extracts structured data. You are taken to the review page.

If nothing readable came out of the upload, KEPT says: "Could not read any documents in that file. Upload a ZIP that contains .md, .txt, .docx, or .pdf files."

## The review page

The review page shows the original filename and a status line like "ready for review · 42 of 42 files read · 1.2 MB".

### Source files

Every file in the archive, each marked **Read** or **Skipped**. If nothing was listed: "No files were listed from this upload."

### Extracted text

The recovered text, so you can check the extraction was sane. If nothing was recovered: "No document text was recovered."

### The extracted sections

Three cards summarise what KEPT found:

- **Knowledge (n)** — the structured knowledge entries, grouped by topic.
- **Facts (n)** — the discrete project facts.
- **Work mentioned in handover (n) — suggestions only** — a list of work that the documents imply but that nobody has agreed to.

Underneath: "After creating the project, use Add Task on the project page to turn any of these into real work."

## Creating the project

When the status is **ready for review**, the **Create project from these documents** card appears. Fill in:

- **Project name**
- **Slug** — the short identifier used in URLs.
- **Existing client** — pick one, or choose **Create a new client**.
- **New client name** — only used when creating a new client.

Press **Approve and create project**. Press **Reject** to discard the import instead.

## After approving

The new project opens on its Overview tab with:

- The facts you imported.
- The knowledge entries under the **Knowledge** tab.
- A team to assign.
- No tasks, until you add them.

Go to **Assign Project** to give it an owner, then use **Add Task** to create real work.

## Recent imports

The **Imports** page keeps a **Recent imports** list showing the original filename, the date, and the status of each upload: **ready for review**, **approved**, **failed**, **processing**, and so on. Empty, it says "No imports yet".

## Secret redaction

Before anything is stored, KEPT scans the extracted text and replaces values that look like credentials. The patterns cover:

- API keys, access keys, auth tokens, and bearer tokens.
- Passwords.
- AWS access key IDs and secret access keys.
- RSA and private keys.
- GitHub tokens and personal access tokens.
- Slack tokens.
- Email addresses.

Each match is replaced with a marker such as `[REDACTED_API_KEY]` or `[REDACTED_EMAIL]`.

> **Note**
> Redaction covers the text KEPT stores and reads. It does not remove the original file from wherever you uploaded it from. Keep your source archives somewhere you control.

## Common issues

- **"File too large (max 50MB)"** — split the archive or remove build artefacts before uploading.
- **"Upload a .zip, .md, or .txt file"** — the file extension is not supported. Rename it or upload a ZIP containing it.
- **"No document text was recovered."** — the archive contains only images or binary files. KEPT needs readable documents.
- **The project was created but has no tasks.** That is expected. Imports create knowledge; you create the work.
- **Some files are marked "Skipped".** Skipped files are listed in the manifest with the reason. Binary or unsupported formats are skipped.

**Next:** [Project Knowledge](./knowledge) — reading and using what KEPT extracted.
