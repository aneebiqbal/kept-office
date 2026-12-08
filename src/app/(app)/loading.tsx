import { PageContainer } from "@/components/ui/page-container";
import { PageHeaderSkeleton, ResponsibilityCardSkeleton, Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageContainer className="animate-fade-in">
      <PageHeaderSkeleton />
      <div className="mb-8 flex gap-4">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-4 w-24" />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <ResponsibilityCardSkeleton />
        <ResponsibilityCardSkeleton />
        <ResponsibilityCardSkeleton />
        <ResponsibilityCardSkeleton />
      </div>
    </PageContainer>
  );
}
