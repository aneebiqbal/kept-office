import { cookies } from "next/headers";
import { withContainer } from "@/config/container";
import { getAuthUserFromSession } from "@/lib/auth/session";
import { AlertCircle, Clock, MessageSquare, Circle, Inbox as InboxIcon } from "lucide-react";
import Link from "next/link";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { buildInboxItems, type InboxItem } from "@/application/inbox-service";

const INBOX_PAGE_SIZE = 50;

const CATEGORY_LABELS: Record<InboxItem["category"], string> = {
  reply_needed: "Reply needed",
  commitment_confirm: "Commitment",
  blocker_input: "Blocker",
  responsibility_update: "Update needed",
};

const CATEGORY_ICONS: Record<InboxItem["category"], typeof MessageSquare> = {
  reply_needed: MessageSquare,
  blocker_input: AlertCircle,
  commitment_confirm: Clock,
  responsibility_update: Circle,
};

const CATEGORY_TONE: Record<InboxItem["category"], "info" | "warning" | "danger" | "neutral"> = {
  reply_needed: "info",
  blocker_input: "warning",
  commitment_confirm: "danger",
  responsibility_update: "neutral",
};

export default async function InboxPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const cookieStore = await cookies();
  const sessionCookie = cookieStore.get("kept_session")?.value;
  const authUser = await getAuthUserFromSession(sessionCookie);
  if (!authUser) return null;

  const orgId = authUser.organization.id;
  const org = authUser.organization;
  const showAll = (await searchParams).all === "true";

  return withContainer(() => sessionCookie ?? null, orgId, async (container) => {
    const { repositories } = container;

    const items = await buildInboxItems(
      repositories,
      authUser.person,
      orgId,
      org?.timezone ?? "UTC",
    );

    const totalItems = items.length;
    const displayedItems = showAll ? items : items.slice(0, INBOX_PAGE_SIZE);
    const hasMore = totalItems > INBOX_PAGE_SIZE && !showAll;

    return (
      <PageContainer>
        <PageHeader
          title="Inbox"
           description={
            totalItems === 0
              ? "Nothing requires your attention."
              : `${totalItems} ${totalItems === 1 ? "item requires" : "items require"} action`
          }
        />

        {totalItems === 0 ? (
          <EmptyState icon={InboxIcon} title="Inbox is empty" description="Replies, blockers, and overdue commitments will land here." />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {displayedItems.map((item) => {
              const Icon = CATEGORY_ICONS[item.category];
              const tone = CATEGORY_TONE[item.category];
              return (
                <Link key={item.id} href={item.ctaHref} className="block h-full">
                  <Card interactive className="flex h-full items-start gap-4 p-6">
                    <div
                      className={
                        tone === "info"
                          ? "flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-info-bg"
                          : tone === "warning"
                            ? "flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-warning-bg"
                            : tone === "danger"
                              ? "flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-danger-bg"
                              : "flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-surface-muted"
                      }
                    >
                      <Icon
                        className={
                          tone === "info"
                            ? "h-4 w-4 text-info"
                            : tone === "warning"
                              ? "h-4 w-4 text-warning"
                              : tone === "danger"
                                ? "h-4 w-4 text-danger"
                                : "h-4 w-4 text-text-muted"
                        }
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[15px] font-semibold text-text">{item.project}</span>
                        <Badge tone={tone === "neutral" ? "neutral" : tone}>{CATEGORY_LABELS[item.category]}</Badge>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-text-muted">{item.reason}</p>
                      <p className="mt-3 text-xs text-text-faint">{item.age}</p>
                    </div>
                    <span className="flex-shrink-0 text-sm font-medium text-text-muted">{item.cta}</span>
                  </Card>
                </Link>
              );
            })}
          </div>
        )}

        {hasMore && (
          <div className="mt-6 text-center">
            <Link href={`/inbox?all=true`}>
              <Button variant="secondary">
                Show all {totalItems} items
              </Button>
            </Link>
          </div>
        )}
      </PageContainer>
    );
  });
}
