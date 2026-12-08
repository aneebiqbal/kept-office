"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { KNOWLEDGE_TOPICS, KNOWLEDGE_TOPIC_LABELS } from "@/domain/knowledge/knowledge";

interface AddKnowledgeFormProps {
  projectId: string;
}

export function AddKnowledgeForm({ projectId }: AddKnowledgeFormProps) {
  const router = useRouter();
  const { show } = useToast();
  const [topic, setTopic] = useState<string>("notes");
  const [content, setContent] = useState("");
  const [tags, setTags] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!content.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/knowledge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          content: content.trim(),
          tags: tags.split(",").map((tag) => tag.trim()).filter(Boolean),
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        show(data.error ?? "Could not add knowledge", "danger");
        return;
      }
      setContent("");
      setTags("");
      show("Knowledge added");
      router.refresh();
    } catch {
      show("Could not add knowledge", "danger");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Select
          aria-label="Knowledge topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          className="sm:w-56"
        >
          {KNOWLEDGE_TOPICS.map((item) => (
            <option key={item} value={item}>{KNOWLEDGE_TOPIC_LABELS[item]}</option>
          ))}
        </Select>
        <Input
          value={tags}
          onChange={(e) => setTags(e.target.value)}
          placeholder="Tags (optional, comma separated)"
          aria-label="Tags"
        />
      </div>
      <Textarea
        value={content}
        onChange={(e) => setContent(e.target.value)}
        rows={3}
        placeholder="What should Kept know about this project?"
        aria-label="Knowledge content"
      />
      <Button type="submit" size="sm" disabled={!content.trim()} loading={submitting}>
        Add knowledge
      </Button>
    </form>
  );
}
