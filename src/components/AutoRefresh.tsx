"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Keeps a server-rendered page live for everyone viewing it: periodically calls
 * router.refresh() (a soft refresh — re-runs the server components, preserves
 * client state and scroll) so changes made by one user appear for the others.
 *
 * Only polls while the tab is visible, and refreshes immediately when the tab
 * regains focus. No websockets/infra — works behind any proxy (e.g. Cloudflare).
 */
export function AutoRefresh({ intervalMs = 5000 }: { intervalMs?: number }) {
  const router = useRouter();

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    // Don't refresh out from under someone who's actively entering data.
    const isEditing = () => {
      const el = document.activeElement as HTMLElement | null;
      const tag = el?.tagName;
      return (
        tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || !!el?.isContentEditable
      );
    };
    const start = () => {
      if (timer == null) {
        timer = setInterval(() => {
          if (document.visibilityState === "visible" && !isEditing()) router.refresh();
        }, intervalMs);
      }
    };
    const stop = () => {
      if (timer != null) {
        clearInterval(timer);
        timer = null;
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        router.refresh(); // catch up immediately on return
        start();
      } else {
        stop();
      }
    };

    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [router, intervalMs]);

  return null;
}
