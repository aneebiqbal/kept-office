"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send, CheckCircle2, Sparkles, Plus, X, Calendar, Trash2, AlertCircle, Copy, Pencil } from "lucide-react";
import type { ClaimFlagDraft } from "@/infrastructure/ai/contracts/ai";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { AssignTaskSheet } from "@/components/task/assign-task-sheet";
import { useToast } from "@/components/ui/toast";

interface ClientMessage {
  id: string;
  text: string;
  direction: string;
  channel: string;
  occurredAt: Date;
}

interface ReplyComposerProps {
  message: ClientMessage;
  projectId: string;
  projectName: string;
  clientId?: string;
  clientName: string;
  projectFacts: string[];
  people: Array<{ id: string; name: string }>;
  /** Whether the employee may create tasks (existing task:create permission). */
  canCreateTask: boolean;
}

interface PotentialTaskItem {
  key: string;
  title: string;
  description: string;
  status: "suggested" | "creating" | "created" | "ignored";
  error?: string;
}

function describeClaim(claim: ClaimFlagDraft): { label: string; tone: "warning" | "danger" | "success" } {
  if (claim.class === "commitment") {
    return { label: "New commitment", tone: "warning" };
  }
  if (claim.class === "verifiable" && !claim.evidenceFound) {
    return { label: "Needs review", tone: "danger" };
  }
  return { label: "Looks fine", tone: "success" };
}

/**
 * One AI-suggested task. Suggestions are unapproved: nothing is created until
 * the employee explicitly opens the existing task flow from here.
 */
function PotentialTaskCard({
  item,
  canCreate,
  onSave,
  onCreate,
  onIgnore,
}: {
  item: PotentialTaskItem;
  canCreate: boolean;
  onSave: (key: string, title: string, description: string) => void;
  onCreate: (key: string, title: string, description: string) => void;
  onIgnore: (key: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description);

  if (item.status === "created") {
    return (
      <div className="rounded-lg bg-success-bg/40 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <CheckCircle2 className="h-3.5 w-3.5 text-success" />
          <p className="text-[13.5px] font-medium text-text">{item.title}</p>
          <Badge tone="success" className="ml-auto">Task created</Badge>
        </div>
      </div>
    );
  }

  const creating = item.status === "creating";

  return (
    <div className="rounded-lg bg-surface px-3 py-2.5">
      {editing ? (
        <div className="space-y-2">
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title"
            aria-label="Edit task title"
          />
          <Textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="Task description"
            aria-label="Edit task description"
          />
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={!title.trim() || !description.trim()}
              onClick={() => {
                onSave(item.key, title.trim(), description.trim());
                setEditing(false);
              }}
            >
              Save
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setTitle(item.title);
                setDescription(item.description);
                setEditing(false);
              }}
            >
              Cancel
            </Button>
          </div>
        </div>
      ) : (
        <>
          <p className="text-[13.5px] font-medium text-text">{item.title}</p>
          <p className="mt-1 text-[11.5px] text-text-muted">{item.description}</p>
          {item.error && (
            <p className="mt-1.5 text-[11.5px] text-danger">{item.error}</p>
          )}
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="ghost"
              icon={<Pencil className="h-3 w-3" />}
              onClick={() => {
                setTitle(item.title);
                setDescription(item.description);
                setEditing(true);
              }}
            >
              Edit
            </Button>
            <Button
              size="sm"
              icon={<Plus className="h-3 w-3" />}
              loading={creating}
              disabled={!canCreate || creating}
              onClick={() => onCreate(item.key, item.title, item.description)}
            >
              Create Task
            </Button>
            <Button size="sm" variant="ghost" onClick={() => onIgnore(item.key)}>
              Ignore
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

export function ReplyComposer({
  message,
  projectId,
  projectName,
  people,
  canCreateTask,
}: ReplyComposerProps) {
  const { show } = useToast();
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [claims, setClaims] = useState<ClaimFlagDraft[]>([]);
  const [editedDraft, setEditedDraft] = useState("");
  const [instructions, setInstructions] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [assignSheet, setAssignSheet] = useState<{ title: string; description: string; key: string } | null>(null);
  const [potentialTasks, setPotentialTasks] = useState<PotentialTaskItem[]>([]);
  const [candidateCommitments, setCandidateCommitments] = useState<Array<{ text: string; dueAt: string | null; sourcePhrase: string }>>([]);
  const [confirmedCommitments, setConfirmedCommitments] = useState<Array<{ text: string; dueAt: string | null }>>([]);
  const [aiServiceIssue, setAiServiceIssue] = useState(false);
  const [draftId, setDraftId] = useState<string | null>(null);
  const [draftVersion, setDraftVersion] = useState<number | null>(null);
  const [status, setStatus] = useState<"draft" | "discarded" | "sent">("draft");
  const [copied, setCopied] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isDiscarding, setIsDiscarding] = useState(false);

  async function handleGenerate(regenerating = false) {
    setIsGenerating(true);
    setError(null);
    setAiServiceIssue(false);
    try {
      const res = await fetch("/api/draft-reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: message.id,
          projectId,
          inboundMessage: message.text,
          instructions: instructions.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof data.error === "string" ? data.error : "Could not generate the reply.");
        return;
      }
      setEditedDraft(data.draftText ?? data.draft?.draftText ?? "");
      setClaims(data.claimFlags ?? []);
      setCandidateCommitments(data.draft?.candidateCommitments ?? []);
      setConfirmedCommitments([]);
      setAiServiceIssue(Boolean(data.aiServiceIssue));
      setDraftId(data.draft?.id ?? null);
      setDraftVersion(data.draft?.version ?? null);
      setStatus("draft");
      setPotentialTasks(
        (data.potentialTasks ?? data.draft?.potentialTasks ?? []).map(
          (task: { title: string; description: string }, index: number) => ({
            key: `potential-${Date.now()}-${index}`,
            title: task.title,
            description: task.description,
            status: "suggested" as const,
          }),
        ),
      );
      if (regenerating) show("Reply regenerated", "success");
    } catch {
      setError("Could not generate the reply. You can still write it manually.");
    } finally {
      setIsGenerating(false);
    }
  }

  function handlePotentialSave(key: string, title: string, description: string) {
    setPotentialTasks((prev) =>
      prev.map((task) =>
        task.key === key ? { ...task, title, description, status: "suggested", error: undefined } : task,
      ),
    );
  }

  function handlePotentialCreate(key: string, title: string, description: string) {
    setPotentialTasks((prev) =>
      prev.map((task) => (task.key === key ? { ...task, status: "creating", error: undefined } : task)),
    );
    setAssignSheet({ title, description, key });
  }

  function handlePotentialCreated(key: string) {
    setPotentialTasks((prev) =>
      prev.map((task) => (task.key === key ? { ...task, status: "created", error: undefined } : task)),
    );
  }

  function handlePotentialError(key: string, message: string) {
    setPotentialTasks((prev) =>
      prev.map((task) => (task.key === key ? { ...task, status: "suggested", error: message } : task)),
    );
  }

  function handlePotentialIgnore(key: string) {
    setPotentialTasks((prev) =>
      prev.map((task) => (task.key === key ? { ...task, status: "ignored" } : task)),
    );
  }

  function handleConfirmCommitment(index: number) {
    const c = candidateCommitments[index];
    if (!c) return;
    setConfirmedCommitments((prev) => [...prev, { text: c.text, dueAt: c.dueAt }]);
    setCandidateCommitments((prev) => prev.filter((_, i) => i !== index));
  }

  function handleRemoveCandidate(index: number) {
    setCandidateCommitments((prev) => prev.filter((_, i) => i !== index));
  }

  function handleRemoveConfirmed(index: number) {
    setConfirmedCommitments((prev) => prev.filter((_, i) => i !== index));
  }

  async function handleCommitCommitments() {
    if (confirmedCommitments.length === 0) return;
    const results: string[] = [];
    for (const c of confirmedCommitments) {
      try {
        const res = await fetch("/api/commitments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId,
            text: c.text,
            dueAt: c.dueAt,
            sourceMessageId: message.id,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          results.push(data.id);
        } else {
          const data = await res.json().catch(() => ({}));
          show(data.error ?? "Could not save commitment", "danger");
        }
      } catch {
        show("Could not save commitment", "danger");
      }
    }
    if (results.length > 0) {
      show(`${results.length} commitment${results.length === 1 ? "" : "s"} recorded`);
      setConfirmedCommitments([]);
      router.refresh();
    }
  }

  async function handleCopy() {
    const text = editedDraft.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      show("Reply copied to clipboard");
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API can be unavailable; select the text as a fallback.
      show("Copy failed — select the text and copy manually", "danger");
    }
  }

  async function handleRecordSent() {
    const text = editedDraft.trim();
    if (!text) {
      show("Nothing to record", "danger");
      return;
    }
    setIsSending(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          text,
          direction: "outbound",
          channel: "email",
          inboundMessageId: message.id,
          draftId: draftId ?? undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        show(data.error ?? "Could not record the sent reply", "danger");
        return;
      }
      setStatus("sent");
      show("Sent reply recorded in Kept");
      setIsOpen(false);
      router.refresh();
    } catch {
      show("Could not record the sent reply", "danger");
    } finally {
      setIsSending(false);
    }
  }

  async function handleDiscard() {
    if (!draftId) {
      setIsOpen(false);
      return;
    }
    setIsDiscarding(true);
    try {
      const res = await fetch("/api/draft-reply", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ draftId, action: "discard" }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        show(data.error ?? "Could not discard the draft", "danger");
        return;
      }
      setStatus("discarded");
      show("Draft discarded");
      setIsOpen(false);
      router.refresh();
    } catch {
      show("Could not discard the draft", "danger");
    } finally {
      setIsDiscarding(false);
    }
  }

  if (!isOpen) {
    return (
      <button
        onClick={() => {
          setIsOpen(true);
          setCandidateCommitments([]);
          setConfirmedCommitments([]);
          setAiServiceIssue(false);
        }}
        className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-text"
      >
        <Send className="h-3 w-3" />
        Draft reply
      </button>
    );
  }

  const hasRiskyClaim = claims.some((c) => c.class === "verifiable" && !c.evidenceFound);
  const visiblePotentialTasks = potentialTasks.filter((task) => task.status !== "ignored");

  return (
    <div className="mt-3 rounded-md border border-border bg-surface-muted/40 p-3">
      {error && <Alert tone="warning" title={error} className="mb-3" />}

      <div>
        <label className="sr-only" htmlFor={`draft-${message.id}`}>
          Edit draft reply
        </label>
        <Textarea
          id={`draft-${message.id}`}
          value={editedDraft}
          onChange={(e) => setEditedDraft(e.target.value)}
          rows={4}
          placeholder="Write a reply, or generate one from this thread."
        />

        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-text-faint">
          {draftVersion !== null && <Badge tone="neutral">v{draftVersion}</Badge>}
          {status === "discarded" && <Badge tone="neutral">Discarded</Badge>}
          {status === "sent" && <Badge tone="success">Recorded as sent</Badge>}
        </div>

        {aiServiceIssue && (
          <Badge tone="danger" icon={<AlertCircle className="h-3 w-3" />} className="mt-2">
            AI service issue — review carefully or write manually
          </Badge>
        )}

        {canCreateTask && visiblePotentialTasks.length > 0 && (
          <div className="mt-3 rounded-lg border border-border bg-surface p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[12.5px] font-semibold text-text">
                Potential tasks
                <span className="ml-2 text-[11px] font-normal text-text-faint">
                  {visiblePotentialTasks.length} suggested
                </span>
              </p>
              <Badge tone="neutral">AI suggests</Badge>
            </div>
            <p className="mt-1 text-[11.5px] text-text-muted">
              Review these suggestions. Nothing is created until you choose a task.
            </p>
            <div className="mt-2.5 space-y-2.5">
              {visiblePotentialTasks.map((task) => (
                <PotentialTaskCard
                  key={task.key}
                  item={task}
                  canCreate={canCreateTask}
                  onSave={handlePotentialSave}
                  onCreate={handlePotentialCreate}
                  onIgnore={handlePotentialIgnore}
                />
              ))}
            </div>
          </div>
        )}

        {claims.length > 0 && (
          <div className="mt-3 space-y-1.5">
            {claims.map((claim, i) => {
              const { label, tone } = describeClaim(claim);
              return (
                <div
                  key={i}
                  className={
                    tone === "success"
                      ? "flex items-start gap-2 text-xs text-success"
                      : tone === "warning"
                        ? "flex items-start gap-2 rounded-md bg-warning-bg px-2.5 py-2 text-xs text-text"
                        : "flex items-start gap-2 rounded-md bg-danger-bg px-2.5 py-2 text-xs text-text"
                  }
                >
                  {tone === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
                  ) : (
                    <span
                      className={
                        tone === "warning"
                          ? "mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase text-warning"
                          : "mt-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase text-danger"
                      }
                    >
                      {label}
                    </span>
                  )}
                  <span>&ldquo;{claim.claim}&rdquo;</span>
                </div>
              );
            })}
            {hasRiskyClaim && (
              <p className="pt-1 text-xs text-text-muted">Review flagged claims before sending.</p>
            )}
          </div>
        )}

        {(candidateCommitments.length > 0 || confirmedCommitments.length > 0) && (
          <div className="mt-4 rounded-lg border border-warning/30 bg-warning-bg/30 p-3">
            <div className="flex items-center gap-2">
              <Calendar className="h-3.5 w-3.5 text-warning" />
              <p className="text-[12.5px] font-semibold text-warning">Commitments</p>
            </div>
            <div className="mt-2.5 space-y-2">
              {candidateCommitments.map((c, i) => (
                <div key={`cand-${i}`} className="flex items-start gap-2 rounded-lg bg-surface px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-text">{c.text}</p>
                    <p className="mt-0.5 text-[11px] text-text-faint">Detected in draft — confirm to record</p>
                  </div>
                  <button
                    onClick={() => handleConfirmCommitment(i)}
                    className="flex-shrink-0 rounded px-2 py-1 text-[11px] font-medium text-success hover:bg-success-bg"
                  >
                    Confirm
                  </button>
                  <button
                    onClick={() => handleRemoveCandidate(i)}
                    aria-label="Remove commitment"
                    className="flex-shrink-0 rounded p-1 text-text-faint hover:text-danger"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
              {confirmedCommitments.map((c, i) => (
                <div key={`conf-${i}`} className="flex items-start gap-2 rounded-lg bg-surface px-3 py-2">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-success" />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-text">{c.text}</p>
                    <p className="mt-0.5 text-[11px] text-success">Confirmed</p>
                  </div>
                  <button
                    onClick={() => handleRemoveConfirmed(i)}
                    aria-label="Remove confirmed commitment"
                    className="flex-shrink-0 rounded p-1 text-text-faint hover:text-danger"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
            {confirmedCommitments.length > 0 && (
              <button
                onClick={handleCommitCommitments}
                className="mt-2.5 w-full rounded-md bg-success px-3 py-2 text-[12px] font-medium text-white hover:bg-success/90"
              >
                Save {confirmedCommitments.length} commitment{confirmedCommitments.length === 1 ? "" : "s"}
              </button>
            )}
            <p className="mt-2 text-[11px] text-text-faint">
              <Badge tone="neutral">AI detects</Badge> <span className="ml-1">You confirm. Commitments become trackable.</span>
            </p>
          </div>
        )}

        <div className="mt-4">
          <label htmlFor={`instructions-${message.id}`} className="mb-1 block text-[12px] font-medium text-text">
            Additional instructions for this reply{" "}
            <span className="font-normal text-text-faint">(optional, applies only to this generation)</span>
          </label>
          <Textarea
            id={`instructions-${message.id}`}
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={2}
            maxLength={2000}
            placeholder="e.g. Keep it short; explain the technical issue simply; do not discuss pricing."
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => handleGenerate(!editedDraft)} loading={isGenerating} icon={<Sparkles className="h-3 w-3" />}>
            {editedDraft ? "Regenerate" : "Generate reply"}
          </Button>
          <Button size="sm" variant="secondary" onClick={handleCopy} disabled={!editedDraft.trim()} icon={<Copy className="h-3 w-3" />}>
            {copied ? "Copied" : "Copy reply"}
          </Button>
          <Button size="sm" onClick={handleRecordSent} loading={isSending} disabled={!editedDraft.trim()}>
            Record as sent
          </Button>
          <Button size="sm" variant="ghost" onClick={handleDiscard} loading={isDiscarding} icon={<X className="h-3 w-3" />}>
            Discard
          </Button>
        </div>
        <p className="mt-2 text-[11px] text-text-faint">
          Kept does not send external email. Copy the reply, send it in your email/Slack client, then record it here.
        </p>
      </div>

      <AssignTaskSheet
        open={assignSheet !== null}
        onClose={() => {
          const key = assignSheet?.key;
          if (key?.startsWith("potential-")) {
            setPotentialTasks((prev) =>
              prev.map((task) =>
                task.key === key && task.status === "creating"
                  ? { ...task, status: "suggested" }
                  : task,
              ),
            );
          }
          setAssignSheet(null);
        }}
        projects={[{ id: projectId, name: projectName }]}
        people={people}
        defaultProjectId={projectId}
        defaultTitle={assignSheet?.title}
        defaultDescription={assignSheet?.description}
        defaultSource="client_message"
        onAssigned={() => {
          const key = assignSheet?.key;
          if (key?.startsWith("potential-")) handlePotentialCreated(key);
          setAssignSheet(null);
        }}
        onError={(message) => {
          const key = assignSheet?.key;
          if (key?.startsWith("potential-")) handlePotentialError(key, message);
        }}
      />
    </div>
  );
}
