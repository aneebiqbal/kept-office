import type { QATaskAttachment, NewQATaskAttachment } from "@/domain/qa/qa-task";

export type { NewQATaskAttachment };

export interface QATaskAttachmentRepository {
  getByQATaskId(qaTaskId: string): Promise<QATaskAttachment[]>;
  getById(id: string): Promise<QATaskAttachment | null>;
  create(data: NewQATaskAttachment): Promise<QATaskAttachment>;
  delete(id: string): Promise<void>;
}
