"use client";

import { useLiveRefresh } from "@/lib/hooks/use-live-refresh";
import { useRouter } from "next/navigation";

export function LiveRefreshWrapper({ children }: { children: React.ReactNode }) {
  const router = useRouter();

  // Refresh on focus/visibility only; a timer re-ran the whole server page.
  useLiveRefresh(() => {
    router.refresh();
  }, { intervalMs: 0 });

  return <>{children}</>;
}
