"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { CheckCircle2, AlertCircle, Circle, Check, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { Select } from "@/components/ui/input";
import { Alert } from "@/components/ui/alert";
import { useToast } from "@/components/ui/toast";

export type UpdateChoiceValue = "progress" | "blocked" | "no_activity" | "completed";

interface Person {
  id: string;
  name: string;
}

interface TaskUpdateSheetProps {
  open: boolean;
  onClose: () => void;
  taskTitle: string;
  projectName: string;
  hasOpenBlocker: boolean;
  hasOpenCommitment: boolean;
  people: Person[];
  taskId?: string;
  existingUpdate?: {
    id: string;
    choice: UpdateChoiceValue;
    note: string;
    canEdit?: boolean;
    waitingOnType?: string | null;
    waitingOnPersonId?: string | null;
  } | null;
  onSubmit: (choice: UpdateChoiceValue, note: string, waitingOnType?: string, waitingOnPersonId?: string) => Promise<boolean | void>;
  onUploadAttachment: (file: File) => Promise<void>;
}

const CHOICES: Array<{ value: UpdateChoiceValue; label: string; description: string; icon: typeof CheckCircle2 }> = [
  { value: "progress", label: "Progress", description: "Made headway today", icon: CheckCircle2 },
  { value: "blocked", label: "Blocked", description: "Something is in the way", icon: AlertCircle },
  { value: "no_activity", label: "No activity", description: "Nothing to report", icon: Circle },
  { value: "completed", label: "Completed", description: "This is done", icon: Check },
];

const WAITING_ON_TYPES = [
  { value: "client", label: "Client" },
  { value: "admin", label: "Admin" },
  { value: "team_member", label: "Team Member" },
  { value: "external", label: "External Service" },
  { value: "other", label: "Other" },
];

export function TaskUpdateSheet({
  open,
  onClose,
  taskTitle,
  projectName,
  hasOpenBlocker,
  hasOpenCommitment,
  people,
  taskId: _taskId,
  existingUpdate,
  onSubmit,
  onUploadAttachment,
}: TaskUpdateSheetProps) {
  const { show } = useToast();
  const [choice, setChoice] = useState<UpdateChoiceValue | null>(null);
  const [note, setNote] = useState("");
  const [blockerDescription, setBlockerDescription] = useState("");
  const [waitingOnType, setWaitingOnType] = useState("");
  const [waitingOnPersonId, setWaitingOnPersonId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [initialized, setInitialized] = useState(false);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (open && !initialized) {
      setChoice(existingUpdate?.choice ?? null);
      setNote(existingUpdate?.note || "");
      setBlockerDescription("");
      setWaitingOnType(existingUpdate?.waitingOnType ?? "");
      setWaitingOnPersonId(existingUpdate?.waitingOnPersonId ?? "");

      if (existingUpdate?.choice === "blocked") {
        const parts = existingUpdate.note?.split("Waiting on ") || [];
        const waitingOnLabel = parts[1]?.replace(/\.$/, "").trim() ?? "";
        setBlockerDescription(parts[0]?.trim() || existingUpdate.note || "");

        if (!existingUpdate.waitingOnType && waitingOnLabel) {
          const person = people.find((p) => p.name === waitingOnLabel);
          if (person) {
            setWaitingOnType("team_member");
            setWaitingOnPersonId(person.id);
          } else {
            const type = WAITING_ON_TYPES.find((t) => t.label.toLowerCase() === waitingOnLabel.toLowerCase());
            if (type) setWaitingOnType(type.value);
          }
        }
      }

      setErrors({});
      setInitialized(true);
    }
    if (!open) {
      setInitialized(false);
    }
  }, [open, existingUpdate, initialized, people]);

  const validate = useCallback((): boolean => {
    const newErrors: Record<string, string> = {};

    if (!choice) {
      newErrors.choice = "Please select a status.";
      setErrors(newErrors);
      return false;
    }

    if (choice === "no_activity" && !note.trim()) {
      newErrors.note = "Please add a short reason for no activity.";
    }

    if (choice === "blocked") {
      if (!blockerDescription.trim()) {
        newErrors.blocker = "Add a blocker note before saving.";
      }
      if (!waitingOnType) {
        newErrors.waitingOn = "Choose who you're waiting on.";
      }
      if (waitingOnType === "team_member" && !waitingOnPersonId) {
        newErrors.waitingOnPerson = "Select the team member you're waiting on.";
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [choice, note, blockerDescription, waitingOnType, waitingOnPersonId]);

  async function handleSubmit() {
    if (submittingRef.current || !validate()) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      let finalNote = note;
      if (choice === "blocked") {
        const parts = [blockerDescription.trim()];
        if (waitingOnType === "team_member" && waitingOnPersonId) {
          const name = people.find((p) => p.id === waitingOnPersonId)?.name;
          if (name) parts.push(`Waiting on ${name}.`);
        } else if (waitingOnType) {
          const typeLabel = WAITING_ON_TYPES.find((t) => t.value === waitingOnType)?.label;
          if (typeLabel) parts.push(`Waiting on ${typeLabel}.`);
        }
        finalNote = parts.filter(Boolean).join(" ");
      }
      const saved = await onSubmit(choice!, finalNote, waitingOnType || undefined, waitingOnPersonId || undefined);
      if (saved !== false) onClose();
    } catch {
      show("Could not save update. Please try again.", "danger");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setUploadError(null);
    try {
      await onUploadAttachment(file);
      show("File uploaded");
    } catch {
      setUploadError("Upload failed. Please try again.");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={existingUpdate ? "Edit today's update" : "Update task"}
      description={`${taskTitle} · ${projectName}`}
      footer={
        <div className="flex gap-2">
          <Button onClick={handleSubmit} disabled={!choice || submitting} loading={submitting} className="flex-1">
            {existingUpdate ? "Save changes" : "Save update"}
          </Button>
          <Button variant="ghost" onClick={onClose} disabled={submitting}>
            Cancel
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {/* Status choices */}
        <div className="grid grid-cols-2 gap-2">
          {CHOICES.map((c) => (
            <button
              key={c.value}
              type="button"
              onClick={() => { setChoice(c.value); setErrors((prev) => ({ ...prev, choice: "" })); }}
              className={cn(
                "flex flex-col items-start gap-1 rounded-xl border px-3.5 py-3 text-left transition-all duration-150",
                choice === c.value
                  ? "border-primary bg-primary-subtle shadow-sm"
                  : "border-border-subtle text-text-secondary hover:border-border hover:bg-surface-muted",
              )}
            >
              <div className="flex items-center gap-2">
                <c.icon className={cn("h-4 w-4", choice === c.value ? "text-primary" : "text-text-muted")} />
                <span className={cn("text-[13px] font-medium", choice === c.value ? "text-primary" : "text-text")}>
                  {c.label}
                </span>
              </div>
              <span className={cn("text-[11px] leading-tight", choice === c.value ? "text-primary/70" : "text-text-faint")}>
                {c.description}
              </span>
            </button>
          ))}
        </div>
        {errors.choice && <p className="text-xs text-danger">{errors.choice}</p>}

        {/* Dynamic fields based on choice */}
        {choice === "blocked" && (
          <div className="space-y-4">
            <FormField label="What's blocking this?" htmlFor="blocker-desc" invalid={!!errors.blocker}>
              <Textarea
                id="blocker-desc"
                rows={3}
                value={blockerDescription}
                onChange={(e) => { setBlockerDescription(e.target.value); setErrors((prev) => ({ ...prev, blocker: "" })); }}
                placeholder="Describe the blocker..."
                invalid={!!errors.blocker}
              />
              {errors.blocker && <p className="mt-1 text-xs text-danger">{errors.blocker}</p>}
            </FormField>

            <FormField label="Waiting on" htmlFor="waiting-on-type" invalid={!!errors.waitingOn}>
              <Select
                id="waiting-on-type"
                value={waitingOnType}
                onChange={(e) => { setWaitingOnType(e.target.value); setErrors((prev) => ({ ...prev, waitingOn: "", waitingOnPerson: "" })); }}
                invalid={!!errors.waitingOn}
              >
                <option value="">Select...</option>
                {WAITING_ON_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </Select>
              {errors.waitingOn && <p className="mt-1 text-xs text-danger">{errors.waitingOn}</p>}
            </FormField>

            {waitingOnType === "team_member" && (
              <FormField label="Who?" htmlFor="waiting-on-person" invalid={!!errors.waitingOnPerson}>
                <Select
                  id="waiting-on-person"
                  value={waitingOnPersonId}
                  onChange={(e) => { setWaitingOnPersonId(e.target.value); setErrors((prev) => ({ ...prev, waitingOnPerson: "" })); }}
                  invalid={!!errors.waitingOnPerson}
                >
                  <option value="">Select team member...</option>
                  {people.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </Select>
                {errors.waitingOnPerson && <p className="mt-1 text-xs text-danger">{errors.waitingOnPerson}</p>}
              </FormField>
            )}
          </div>
        )}

        {choice === "no_activity" && (
          <div>
            <FormField label="Reason" htmlFor="no-activity-note" invalid={!!errors.note}>
              <Textarea
                id="no-activity-note"
                rows={3}
                value={note}
                onChange={(e) => { setNote(e.target.value); setErrors((prev) => ({ ...prev, note: "" })); }}
                placeholder="e.g. Waiting for client credentials"
                invalid={!!errors.note}
              />
              {errors.note && <p className="mt-1 text-xs text-danger">{errors.note}</p>}
            </FormField>
          </div>
        )}

        {choice === "progress" && (
          <div>
            <FormField label="Your update" htmlFor="progress-note">
              <Textarea
                id="progress-note"
                rows={3}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What did you get done today?"
              />
            </FormField>
          </div>
        )}

        {choice === "completed" && (
          <div className="space-y-4">
            {(hasOpenBlocker || hasOpenCommitment) && (
              <Alert tone="warning" title="This task still has open items">
                {hasOpenBlocker && <p>An open blocker hasn&apos;t been resolved.</p>}
                {hasOpenCommitment && <p>There&apos;s an outstanding commitment tied to this work.</p>}
              </Alert>
            )}
            <FormField label="Final note" htmlFor="completed-note">
              <Textarea
                id="completed-note"
                rows={2}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Anything worth recording before closing this out?"
              />
            </FormField>
          </div>
        )}

        {/* File upload */}
        {choice && (
          <div>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border-subtle px-4 py-3 text-sm text-text-muted transition-colors hover:border-border hover:bg-surface-muted">
              <Upload className="h-4 w-4" />
              {uploading ? "Uploading..." : "Attach a file (optional)"}
              <input
                type="file"
                className="hidden"
                onChange={handleFileUpload}
                disabled={uploading}
                accept="image/*,video/*,.pdf,.doc,.docx,.xls,.xlsx,.txt,.log"
              />
            </label>
            {uploadError && <p className="mt-1 text-xs text-danger">{uploadError}</p>}
          </div>
        )}
      </div>
    </Sheet>
  );
}
