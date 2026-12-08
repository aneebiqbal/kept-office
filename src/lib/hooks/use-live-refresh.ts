"use client";

import { useEffect, useRef, useCallback } from "react";

interface UseLiveRefreshOptions {
  /** Polling interval in ms. Default 45000 (45s). Set to 0 to disable polling. */
  intervalMs?: number;
  /** Refresh when window regains focus. Default true. */
  refreshOnFocus?: boolean;
  /** Refresh when tab becomes visible. Default true. */
  refreshOnVisibility?: boolean;
  /** Skip initial mount. Default true. */
  skipInitial?: boolean;
}

/**
 * Lightweight live refresh for command-center views.
 *
 * - Polls at the configured interval while the page is visible.
 * - Immediately refreshes on window focus / tab visibility change.
 * - Pauses polling when the tab is hidden (no wasted DB load).
 * - Cleans up on unmount.
 */
export function useLiveRefresh(
  refreshFn: () => void,
  options: UseLiveRefreshOptions = {},
) {
  const {
    intervalMs = 45000,
    refreshOnFocus = true,
    refreshOnVisibility = true,
    skipInitial = true,
  } = options;

  const fnRef = useRef(refreshFn);
  fnRef.current = refreshFn;
  const isFirstRender = useRef(skipInitial);
  const isVisible = useRef(true);

  const safeRefresh = useCallback(() => {
    if (isVisible.current) {
      fnRef.current();
    }
  }, []);

  useEffect(() => {
    if (intervalMs <= 0) return;

    const id = setInterval(() => {
      safeRefresh();
    }, intervalMs);

    return () => clearInterval(id);
  }, [intervalMs, safeRefresh]);

  useEffect(() => {
    if (!refreshOnFocus) return;

    const handleFocus = () => {
      if (isFirstRender.current) {
        isFirstRender.current = false;
        return;
      }
      safeRefresh();
    };

    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [refreshOnFocus, safeRefresh]);

  useEffect(() => {
    if (!refreshOnVisibility) return;

    const handleVisibility = () => {
      if (document.hidden) {
        isVisible.current = false;
      } else {
        isVisible.current = true;
        if (!isFirstRender.current) {
          safeRefresh();
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [refreshOnVisibility, safeRefresh]);
}
