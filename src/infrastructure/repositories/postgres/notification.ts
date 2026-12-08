import { eq, and, desc, sql } from "drizzle-orm";
import type { NotificationRepository, Notification, NewNotification } from "@/infrastructure/repositories/contracts/notification";
import { getDb } from "@/infrastructure/db";
import { notifications } from "@/infrastructure/db/schema";

function rowToNotification(row: typeof notifications.$inferSelect): Notification {
  return {
    id: row.id,
    orgId: row.orgId,
    personId: row.personId,
    type: row.type,
    title: row.title,
    message: row.message,
    linkHref: row.linkHref,
    status: row.status as Notification["status"],
    createdAt: row.createdAt,
    readAt: row.readAt,
  };
}

export class PostgresNotificationRepository implements NotificationRepository {
  private db = getDb();

  async getByPerson(personId: string, status?: string): Promise<Notification[]> {
    const conditions = [eq(notifications.personId, personId)];
    if (status) conditions.push(eq(notifications.status, status));
    const rows = await this.db.select().from(notifications)
      .where(and(...conditions))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    return rows.map(rowToNotification);
  }

  async getUnreadCount(personId: string): Promise<number> {
    const rows = await this.db.select({ count: sql<number>`count(*)` })
      .from(notifications)
      .where(and(eq(notifications.personId, personId), eq(notifications.status, "unread")));
    return rows[0]?.count ?? 0;
  }

  async create(data: NewNotification): Promise<Notification> {
    const rows = await this.db.insert(notifications).values({
      orgId: data.orgId,
      personId: data.personId,
      type: data.type,
      title: data.title,
      message: data.message ?? null,
      linkHref: data.linkHref ?? null,
      status: data.status ?? "unread",
    }).returning();
    return rowToNotification(rows[0]);
  }

  async markRead(id: string): Promise<void> {
    await this.db.update(notifications)
      .set({ status: "read", readAt: new Date() })
      .where(eq(notifications.id, id));
  }

  async markAllRead(personId: string): Promise<void> {
    await this.db.update(notifications)
      .set({ status: "read", readAt: new Date() })
      .where(and(eq(notifications.personId, personId), eq(notifications.status, "unread")));
  }

  async dismiss(id: string): Promise<void> {
    await this.db.update(notifications)
      .set({ status: "dismissed" })
      .where(eq(notifications.id, id));
  }
}
