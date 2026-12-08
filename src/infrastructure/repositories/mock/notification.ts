import type { NotificationRepository, Notification, NewNotification, NotificationStatus } from "@/infrastructure/repositories/contracts/notification";
import { generateId } from "@/lib/utils";

export class MockNotificationRepository implements NotificationRepository {
  private notifications: Map<string, Notification> = new Map();

  async getByPerson(personId: string, status?: NotificationStatus): Promise<Notification[]> {
    return Array.from(this.notifications.values())
      .filter((n) => n.personId === personId && (!status || n.status === status))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, 50);
  }

  async getUnreadCount(personId: string): Promise<number> {
    return Array.from(this.notifications.values()).filter(
      (n) => n.personId === personId && n.status === "unread",
    ).length;
  }

  async create(data: NewNotification): Promise<Notification> {
    const notification: Notification = {
      id: generateId(),
      orgId: data.orgId,
      personId: data.personId,
      type: data.type,
      title: data.title,
      message: data.message ?? null,
      linkHref: data.linkHref ?? null,
      status: data.status ?? "unread",
      createdAt: new Date(),
      readAt: null,
    };
    this.notifications.set(notification.id, notification);
    return notification;
  }

  async markRead(id: string): Promise<void> {
    const n = this.notifications.get(id);
    if (n) {
      n.status = "read";
      n.readAt = new Date();
    }
  }

  async markAllRead(personId: string): Promise<void> {
    for (const n of this.notifications.values()) {
      if (n.personId === personId && n.status === "unread") {
        n.status = "read";
        n.readAt = new Date();
      }
    }
  }

  async dismiss(id: string): Promise<void> {
    const n = this.notifications.get(id);
    if (n) n.status = "dismissed";
  }
}
