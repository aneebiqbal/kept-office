"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Upload } from "lucide-react";

interface ImportKnowledgeFormProps {
  projectId: string;
}

/**
 * Uploads a ZIP/document archive into an EXISTING project. The native form
 * posts to the existing import pipeline, which redirects to the review page.
 * Nothing is added until the admin approves the review.
 */
export function ImportKnowledgeForm({ projectId }: ImportKnowledgeFormProps) {
  const [file, setFile] = useState<File | null>(null);

  return (
    <form action="/api/imports" method="POST" encType="multipart/form-data" className="space-y-3">
      <input type="hidden" name="projectId" value={projectId} />
      <input
        name="file"
        type="file"
        accept=".zip,.md,.txt,.markdown"
        required
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        className="w-full text-sm"
        aria-label="ZIP or document file"
      />
      <Button
        type="submit"
        size="sm"
        icon={<Upload className="h-3.5 w-3.5" />}
        disabled={!file}
      >
        Upload and review
      </Button>
    </form>
  );
}
