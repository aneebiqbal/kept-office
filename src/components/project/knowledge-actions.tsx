"use client";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { AddFactForm } from "@/components/project/add-fact-form";
import { AddKnowledgeForm } from "@/components/project/add-knowledge-form";
import { ImportKnowledgeForm } from "@/components/project/import-knowledge-form";

interface KnowledgeActionsProps {
  projectId: string;
  canManage: boolean;
  canImport: boolean;
}

/**
 * The three ways to add knowledge to an existing project:
 * a single fact, a manual knowledge entry, or a ZIP import that is reviewed
 * before anything is applied.
 */
export function KnowledgeActions({ projectId, canManage, canImport }: KnowledgeActionsProps) {
  if (!canManage && !canImport) return null;

  return (
    <Card className="mb-8">
      <CardHeader>Add knowledge</CardHeader>
      <CardContent className="space-y-6">
        {canManage && (
          <div>
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">
              Add fact
            </p>
            <AddFactForm projectId={projectId} />
          </div>
        )}
        {canManage && (
          <div>
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">
              Add knowledge entry
            </p>
            <AddKnowledgeForm projectId={projectId} />
          </div>
        )}
        {canImport && (
          <div>
            <p className="mb-2 text-[12px] font-semibold uppercase tracking-[0.14em] text-text-faint">
              Update Knowledge Base
            </p>
            <p className="mb-3 text-[12.5px] leading-relaxed text-text-muted">
              Upload a ZIP of documents to extract facts and knowledge into this project.
              Nothing is added until you approve the review.
            </p>
            <ImportKnowledgeForm projectId={projectId} />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
