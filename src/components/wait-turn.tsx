"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { waitingFetch } from "@/lib/wait-turn";

const NOTICE = "wait-turn";
let waitingNow = 0;

function tell(waiting: boolean) {
  waitingNow += waiting ? 1 : -1;
  if (waitingNow > 0) {
    toast.loading("The tool is busy: this screen is waiting for its turn and opens by itself.", {
      id: NOTICE,
      description: "No need to reload or click again.",
    });
  } else {
    toast.dismiss(NOTICE);
  }
}

function pause(ms: number, signal?: AbortSignal | null): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(false);
    const timer = window.setTimeout(() => resolve(true), ms);
    signal?.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        resolve(false);
      },
      { once: true },
    );
  });
}

declare global {
  interface Window {
    __waitTurn?: boolean;
  }
}

/**
 * In the layout: from here on, a screen the hosting plan refuses waits and
 * asks again by itself (see `@/lib/wait-turn`). Set up once per browser tab.
 */
export function WaitTurn() {
  useEffect(() => {
    if (window.__waitTurn) return;
    window.__waitTurn = true;
    const plain = window.fetch.bind(window);
    window.fetch = waitingFetch(plain, tell, pause);
  }, []);
  return null;
}
