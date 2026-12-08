import type { NotificationRepository } from "@/infrastructure/repositories/contracts/notification";

export class NotificationService {
  constructor(private notificationRepo: NotificationRepository) {}

  async getForPerson(personId: string, unreadOnly = false) {
    return this.notificationRepo.getByPerson(personId, unreadOnly ? "unread" : undefined);
  }

  async getUnreadCount(personId: string) {
    return this.notificationRepo.getUnreadCount(personId);
  }

  async markRead(id: string) {
    await this.notificationRepo.markRead(id);
  }

  async markAllRead(personId: string) {
    await this.notificationRepo.markAllRead(personId);
  }

  async dismiss(id: string) {
    await this.notificationRepo.dismiss(id);
  }

  async notify(params: {
    orgId: string;
    personId: string;
    type: string;
    title: string;
    message?: string | null;
    linkHref?: string | null;
  }) {
    return this.notificationRepo.create(params);
  }
}
