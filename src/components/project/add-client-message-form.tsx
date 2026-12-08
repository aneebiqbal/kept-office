"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Textarea, Select } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { useToast } from "@/components/ui/toast";

interface AddClientMessageFormProps {
  projectId: string;
}

export function AddClientMessageForm({ projectId }: AddClientMessageFormProps) {
  const router = useRouter();
  const { show } = useToast();
  const [text, setText] = useState("");
  const [direction, setDirection] = useState("inbound");
  const [channel, setChannel] = useState("email");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, text: text.trim(), direction, channel }),
      });
      if (!res.ok) {
        const data = await res.json();
        show(data.error ?? "Could not save message", "danger");
        return;
      }
      setText("");
      show("Message saved");
      router.refresh();
    } catch {
      show("Could not save message", "danger");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3 rounded-xl border border-border-subtle bg-surface p-4">
      <p className="text-[13px] font-medium text-text">Add a client message</p>
      <div className="grid grid-cols-2 gap-3">
        <FormField label="Direction" htmlFor="direction">
          <Select id="direction" value={direction} onChange={(e) => setDirection(e.target.value)}>
            <option value="inbound">From client</option>
            <option value="outbound">From us</option>
          </Select>
        </FormField>
        <FormField label="Channel" htmlFor="channel">
          <Select id="channel" value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="email">Email</option>
            <option value="slack">Slack</option>
            <option value="github">GitHub</option>
          </Select>
        </FormField>
      </div>
      <FormField label="Message" htmlFor="message-text">
        <Textarea
          id="message-text"
          rows={4}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Paste the client email or Slack message here..."
        />
      </FormField>
      <Button type="submit" disabled={!text.trim()} loading={submitting}>
        Save message
      </Button>
    </form>
  );
}
