"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** Seconds before the one automatic second try: spread out, so several people do not all ask again at once. */
const WAIT_FROM = 4;
const WAIT_SPREAD = 6;

/**
 * What a screen shows when its data could not be read (usually: many people
 * at once and the database answered too slowly). It tries once more by
 * itself after a few seconds, then leaves it to the person: reloading the
 * browser over and over is what keeps a busy tool busy (plan 047).
 */
export function BusyScreen({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  const [left, setLeft] = useState<number | null>(null);

  useEffect(() => {
    // one automatic try per visit to this screen
    const key = `retried:${window.location.pathname}${window.location.search}`;
    let already = false;
    try {
      already = window.sessionStorage.getItem(key) === error.digest;
      window.sessionStorage.setItem(key, error.digest ?? "x");
    } catch {
      already = true;
    }
    if (already) return;
    // the countdown shows from its first tick, a second from now
    let seconds = WAIT_FROM + Math.floor(Math.random() * WAIT_SPREAD) + 1;
    const timer = window.setInterval(() => {
      seconds -= 1;
      setLeft(seconds);
      if (seconds <= 0) {
        window.clearInterval(timer);
        unstable_retry();
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [error, unstable_retry]);

  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-24 text-center">
      <h2 className="text-lg font-semibold">This screen could not be loaded</h2>
      <p className="text-sm text-muted-foreground">
        The tool is busy right now. Nothing was lost: what you saved is saved.{" "}
        {left !== null && left > 0
          ? `Trying again in ${left} seconds.`
          : "Wait a few seconds, then try again. Please do not reload the page over and over: that keeps it busy for everyone."}
      </p>
      <Button onClick={() => unstable_retry()}>Try again</Button>
      {error.digest ? (
        <p className="text-xs text-muted-foreground">Reference for the admin: {error.digest}</p>
      ) : null}
    </div>
  );
}
