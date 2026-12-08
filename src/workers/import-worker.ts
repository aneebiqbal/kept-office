import { getDb } from "@/infrastructure/db";
import { projectImports } from "@/infrastructure/db/schema";
import { eq } from "drizzle-orm";
import { withContainer } from "@/config/container";
import { redactSecrets } from "@/lib/safe-import/secret-redactor";
import { extractProjectUnderstanding } from "@/application/knowledge/extraction-engine";
import { extractTextFromZipBuffer } from "@/lib/safe-import/zip-text";

export async function processImportWorker(importId: string): Promise<void> {
  const db = getDb();

  const rows = await db.select().from(projectImports).where(eq(projectImports.id, importId)).limit(1);
  const imp = rows[0];
  if (!imp) return;

  await db.update(projectImports)
    .set({ status: "processing", updatedAt: new Date() })
    .where(eq(projectImports.id, importId));

  try {
    const storageUrl = process.env.NEON_STORAGE_URL;
    if (!storageUrl) throw new Error("NEON_STORAGE_URL is not configured");

    const downloadUrl = `${storageUrl.replace(/\/$/, "")}/${imp.storageKey}`;
    const res = await fetch(downloadUrl);
    if (!res.ok) throw new Error(`Failed to download ZIP: ${res.status}`);

    const arrayBuffer = await res.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { files, text } = extractTextFromZipBuffer(buffer);

    await db.update(projectImports)
      .set({ fileManifest: files, updatedAt: new Date() })
      .where(eq(projectImports.id, importId));

    const redactedText = redactSecrets(text);

    await db.update(projectImports)
      .set({ extractedText: redactedText.substring(0, 100000), redactedText: redactedText.substring(0, 100000), updatedAt: new Date() })
      .where(eq(projectImports.id, importId));

    // Background workers resolve AI through the same organisation runtime as
    // request handlers, so imports use the organisation's saved routing. The
    // shared engine is the same one the upload route uses.
    const extractedData = await withContainer(() => null, imp.orgId, async (container) => {
      const understanding = await extractProjectUnderstanding(
        files.map((file) => ({
          path: file.path,
          text: redactSecrets(file.text),
          type: file.type,
          size: file.size,
          sourceType: "zip" as const,
        })),
        imp.orgId,
        container.aiExecutor,
        { sourceType: "zip" },
      );
      return {
        facts: understanding.facts,
        knowledgeEntries: understanding.knowledgeEntries,
        suggestedWork: understanding.suggestedWork,
        clientContext: {},
        overview: understanding.overview,
        modules: understanding.modules,
      };
    });

    await db.update(projectImports)
      .set({ extractedData, status: "ready_for_review", updatedAt: new Date() })
      .where(eq(projectImports.id, importId));
  } catch (error) {
    await db.update(projectImports)
      .set({
        status: "failed",
        errorMessage: error instanceof Error ? error.message : "Unknown error",
        updatedAt: new Date(),
      })
      .where(eq(projectImports.id, importId));
  }
}
