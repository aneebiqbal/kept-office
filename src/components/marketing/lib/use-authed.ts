"use client";

import { useEffect, useState } from "react";

/**
 * Resolves whether a session exists so marketing CTAs can offer
 * "Open Kept" to signed-in visitors. The landing page itself stays
 * fully static; this is a progressive enhancement fetched once on mount.
 */
export function useAuthed(): boolean {
  const [authed, setAuthed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/auth/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { authed?: boolean } | null) => {
        if (!cancelled && data?.authed) setAuthed(true);
      })
      .catch(() => {
        // Marketing CTAs default to "Get started" — no action needed.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return authed;
}
