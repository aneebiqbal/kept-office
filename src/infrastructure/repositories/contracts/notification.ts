export type NotificationStatus = "unread" | "read" | "dismissed";

export interface Notification {
  id: string;
  orgId: string;
  personId: string;
  type: string;
  title: string;
  message: string | null;
  linkHref: string | null;
  status: NotificationStatus;
  createdAt: Date;
  readAt: Date | null;
}

export interface NewNotification {
  orgId: string;
  personId: string;
  type: string;
  title: string;
  message?: string | null;
  linkHref?: string | null;
  status?: NotificationStatus;
}

export interface NotificationRepository {
  getByPerson(personId: string, status?: NotificationStatus): Promise<Notification[]>;
  getUnreadCount(personId: string): Promise<number>;
  create(data: NewNotification): Promise<Notification>;
  markRead(id: string): Promise<void>;
  markAllRead(personId: string): Promise<void>;
  dismiss(id: string): Promise<void>;
}
