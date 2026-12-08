import { PageContainer } from "@/components/ui/page-container";
import { PageHeaderSkeleton, InboxItemSkeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageContainer className="animate-fade-in">
      <PageHeaderSkeleton />
      <div className="grid gap-4 lg:grid-cols-2">
        <InboxItemSkeleton />
        <InboxItemSkeleton />
        <InboxItemSkeleton />
        <InboxItemSkeleton />
      </div>
    </PageContainer>
  );
}
