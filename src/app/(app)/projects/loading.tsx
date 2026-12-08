import { PageContainer } from "@/components/ui/page-container";
import { PageHeaderSkeleton, ProjectCardSkeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <PageContainer className="animate-fade-in">
      <PageHeaderSkeleton />
      <div className="grid gap-4 md:grid-cols-2">
        <ProjectCardSkeleton />
        <ProjectCardSkeleton />
        <ProjectCardSkeleton />
        <ProjectCardSkeleton />
      </div>
    </PageContainer>
  );
}
