import { PageContainer } from "@/components/ui/page-container";
import { PageHeaderSkeleton, CardSkeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageContainer>
      <PageHeaderSkeleton />
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    </PageContainer>
  );
}
