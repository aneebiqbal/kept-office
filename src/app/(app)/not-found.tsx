import Link from "next/link";
import { FileQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex h-full items-center justify-center px-6">
      <div className="max-w-sm text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-surface-muted">
          <FileQuestion className="h-5 w-5 text-text-faint" />
        </div>
        <h2 className="mt-4 text-md font-semibold text-text">Page not found</h2>
        <p className="mt-1.5 text-sm text-text-muted">
          The page you&apos;re looking for doesn&apos;t exist.
        </p>
        <Link href="/today">
          <Button className="mt-5">Go to Today</Button>
        </Link>
      </div>
    </div>
  );
}
