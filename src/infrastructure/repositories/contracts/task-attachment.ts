import type { TaskAttachment } from "@/domain/tasks/task";

export interface NewTaskAttachment {
  orgId: string;
  taskId: string;
  uploadedBy: string;
  fileName: string;
  fileSize: number;
  fileType: string;
  storageKey: string;
  description?: string | null;
}

export interface TaskAttachmentRepository {
  getByTaskId(taskId: string): Promise<TaskAttachment[]>;
  getById(id: string): Promise<TaskAttachment | null>;
  create(data: NewTaskAttachment): Promise<TaskAttachment>;
  delete(id: string): Promise<void>;
}
