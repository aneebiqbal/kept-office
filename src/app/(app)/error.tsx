"use client";

import { AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex h-full items-center justify-center px-6">
      <div className="max-w-sm text-center">
        <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-danger-bg">
          <AlertCircle className="h-5 w-5 text-danger" />
        </div>
        <h2 className="mt-4 text-md font-semibold text-text">Something went wrong</h2>
        <p className="mt-1.5 text-sm text-text-muted">
          {error.message || "An unexpected error occurred. Your data is safe."}
        </p>
        <Button onClick={reset} className="mt-5">
          Try again
        </Button>
      </div>
    </div>
  );
}
