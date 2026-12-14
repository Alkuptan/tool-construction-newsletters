"use client";

import { useEffect, useState, useTransition } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ageText, drawnAt, noteDrawn, notingFetch, screenKey } from "@/lib/screen-age";

declare global {
  interface Window {
    __screenAge?: boolean;
  }
}

/**
 * In the header: "As of 2 minutes ago · Refresh" once the screen on show is
 * more than a minute old (a screen kept in the browser, or a tab left open).
 * Refresh asks for this screen again; nothing shows on a current screen.
 */
export function ScreenAge() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const key = screenKey(pathname + (search ? `?${search}` : ""));
  const router = useRouter();
  const [asking, startAsking] = useTransition();
  // what is shown is worked out on a tick, never when a request is answered
  const [shown, setShown] = useState<{ key: string; text: string | null }>({ key, text: null });

  useEffect(() => {
    if (!window.__screenAge) {
      window.__screenAge = true;
      const plain = window.fetch.bind(window);
      window.fetch = notingFetch(plain, () => window.location.pathname + window.location.search);
    }
  }, []);

  useEffect(() => {
    // a screen that arrived with the page itself (a full load) is new now
    if (drawnAt(key) === undefined) noteDrawn(key, Date.now());
    const tick = () => {
      const at = drawnAt(key);
      const text = at === undefined ? null : ageText(Date.now() - at);
      setShown((was) => (was.key === key && was.text === text ? was : { key, text }));
    };
    tick();
    const timer = window.setInterval(tick, 10_000);
    return () => window.clearInterval(timer);
  }, [key, asking]);

  const text = shown.key === key ? shown.text : null;
  if (!text) return null;
  return (
    <p className="text-xs text-muted-foreground" aria-live="off" data-screen-age>
      <span className="hidden sm:inline">As of </span>
      {text}
      {" · "}
      <button
        type="button"
        className="underline underline-offset-2 hover:text-foreground disabled:opacity-60"
        disabled={asking}
        onClick={() => startAsking(() => router.refresh())}
      >
        {asking ? "Refreshing…" : "Refresh"}
      </button>
    </p>
  );
}
