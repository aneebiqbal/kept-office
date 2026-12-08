import { eq, sql } from "drizzle-orm";
import { getAuthDb } from "@/infrastructure/db";
import {
  organizationBilling,
  billingEvents,
  people,
  organizationInvites,
} from "@/infrastructure/db/schema";
import {
  newBillingRecord,
  type BillingRecord,
  type BillingStore,
  type BillingUnit,
} from "@/application/billing-service";
import type { BillingState } from "@/domain/billing/billing";
export class PostgresBillingStore implements BillingStore {
  async orgForCustomer(id: string) {
    const [r] = await getAuthDb()
      .select()
      .from(organizationBilling)
      .where(eq(organizationBilling.customerId, id));
    return r?.orgId ?? null;
  }
  async readState(orgId: string): Promise<BillingRecord | null> {
    const [row] = await getAuthDb()
      .select()
      .from(organizationBilling)
      .where(eq(organizationBilling.orgId, orgId));
    return row ? { ...row, state: row.state as BillingState } : null;
  }
  async locked<T>(
    orgId: string,
    fn: (unit: BillingUnit) => Promise<T>,
  ): Promise<T> {
    return getAuthDb().transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${orgId}, 0))`,
      );
      const [row] = await tx
        .select()
        .from(organizationBilling)
        .where(eq(organizationBilling.orgId, orgId));
      const record = row
        ? { ...row, state: row.state as BillingState }
        : newBillingRecord(orgId);
      return fn({
        record,
        usage: async () => {
          const members = await tx
            .select()
            .from(people)
            .where(eq(people.orgId, orgId));
          const invites = await tx
            .select()
            .from(organizationInvites)
            .where(eq(organizationInvites.orgId, orgId));
          return {
            members: members.filter((p) => p.active).length,
            reserved: invites.filter(
              (i) =>
                !i.acceptedAt &&
                !i.revokedAt &&
                i.expiresAt > new Date() &&
                !members.some(
                  (p) =>
                    p.active && p.email.toLowerCase() === i.email.toLowerCase(),
                ),
            ).length,
          };
        },
        save: async () => {
          await tx
            .insert(organizationBilling)
            .values(record)
            .onConflictDoUpdate({
              target: organizationBilling.orgId,
              set: {
                customerId: record.customerId,
                subscriptionId: record.subscriptionId,
                state: record.state,
              },
            });
        },
        seen: async (id) =>
          !!(
            await tx
              .select()
              .from(billingEvents)
              .where(eq(billingEvents.id, id))
          )[0],
        mark: async (id) => {
          await tx.insert(billingEvents).values({ id, orgId });
        },
      });
    });
  }
}
