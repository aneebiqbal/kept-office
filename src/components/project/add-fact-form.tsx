"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

const FACT_TYPES = ["context", "stack", "client", "deployment", "constraint", "other"];

interface AddFactFormProps {
  projectId: string;
}

export function AddFactForm({ projectId }: AddFactFormProps) {
  const router = useRouter();
  const { show } = useToast();
  const [fact, setFact] = useState("");
  const [factType, setFactType] = useState("context");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!fact.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/projects/${projectId}/facts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fact: fact.trim(), factType }),
      });
      if (!res.ok) {
        const data = await res.json();
        show(data.error ?? "Could not add fact", "danger");
        return;
      }
      setFact("");
      show("Fact added");
      router.refresh();
    } catch {
      show("Could not add fact", "danger");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2 sm:flex-row">
      <Select
        aria-label="Fact type"
        value={factType}
        onChange={(e) => setFactType(e.target.value)}
        className="sm:w-40"
      >
        {FACT_TYPES.map((type) => (
          <option key={type} value={type}>{type}</option>
        ))}
      </Select>
      <Input
        value={fact}
        onChange={(e) => setFact(e.target.value)}
        placeholder="Add a project fact..."
        aria-label="Fact"
      />
      <Button type="submit" size="sm" disabled={!fact.trim()} loading={submitting}>
        Add fact
      </Button>
    </form>
  );
}
