"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";

const TONES = ["professional", "friendly", "formal", "conversational", "direct"];
const DETAILS = ["concise", "balanced", "detailed"];
const TECHNICAL_LEVELS = ["non-technical", "moderate", "technical"];

interface ProfileForm {
  technicalLevel: string;
  communicationTone: string;
  preferredDetail: string;
  preferredLanguage: string;
  terminologyNotes: string;
  communicationNotes: string;
}

export function ClientCommunicationProfile({
  clientId,
  initial,
  canManage,
}: {
  clientId: string;
  initial: ProfileForm;
  canManage: boolean;
}) {
  const { show } = useToast();
  const [form, setForm] = useState<ProfileForm>(initial);
  const [saving, setSaving] = useState(false);

  function update<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch(`/api/clients/${clientId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        show(data.error ?? "Could not save preferences", "danger");
        return;
      }
      show("Communication preferences saved", "success");
    } catch {
      show("Could not save preferences", "danger");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="rounded-xl border border-line bg-surface p-4">
      <p className="text-[13px] font-medium text-text">Client communication preferences</p>
      <p className="mt-1 text-[12px] text-text-muted">
        Used to guide AI-generated replies for this client.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <FormField label="Technical level" htmlFor="client-technical-level">
          <Select
            id="client-technical-level"
            value={form.technicalLevel}
            disabled={!canManage}
            onChange={(e) => update("technicalLevel", e.target.value)}
          >
            {TECHNICAL_LEVELS.map((level) => (
              <option key={level} value={level}>
                {level}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Tone" htmlFor="client-tone">
          <Select
            id="client-tone"
            value={form.communicationTone}
            disabled={!canManage}
            onChange={(e) => update("communicationTone", e.target.value)}
          >
            {TONES.map((tone) => (
              <option key={tone} value={tone}>
                {tone}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Preferred detail" htmlFor="client-detail">
          <Select
            id="client-detail"
            value={form.preferredDetail}
            disabled={!canManage}
            onChange={(e) => update("preferredDetail", e.target.value)}
          >
            {DETAILS.map((detail) => (
              <option key={detail} value={detail}>
                {detail}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField label="Preferred language" htmlFor="client-language">
          <Input
            id="client-language"
            value={form.preferredLanguage}
            disabled={!canManage}
            maxLength={16}
            onChange={(e) => update("preferredLanguage", e.target.value)}
          />
        </FormField>
        <FormField label="Terminology to prefer or avoid" htmlFor="client-terminology" optional>
          <Textarea
            id="client-terminology"
            value={form.terminologyNotes}
            disabled={!canManage}
            rows={2}
            maxLength={2000}
            onChange={(e) => update("terminologyNotes", e.target.value)}
          />
        </FormField>
        <FormField label="Important communication notes" htmlFor="client-notes" optional>
          <Textarea
            id="client-notes"
            value={form.communicationNotes}
            disabled={!canManage}
            rows={2}
            maxLength={2000}
            onChange={(e) => update("communicationNotes", e.target.value)}
          />
        </FormField>
      </div>

      {canManage && (
        <div className="mt-4 flex justify-end">
          <Button size="sm" onClick={handleSave} loading={saving}>
            Save preferences
          </Button>
        </div>
      )}
    </div>
  );
}
