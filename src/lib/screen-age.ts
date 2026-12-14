// How old is the screen a person is looking at? A screen opened in the last
// three minutes comes back from the browser without being asked for again
// (DECISIONS 0072), and a tab can stay open for an hour. The tool notes when
// each screen's data last arrived and says so once it is more than a minute
// old, with a Refresh beside it (plan 060 step 2).

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

/** A screen is named by its address: path and filters, without Next's own marker. */
export function screenKey(address: string, base = "http://x"): string {
  const url = new URL(address, base);
  url.searchParams.delete("_rsc");
  const search = url.searchParams.toString();
  return url.pathname + (search ? `?${search}` : "");
}

const drawn = new Map<string, number>();

// Noting is silent on purpose: nothing on screen is drawn again when a
// request is answered. A component redrawn at the very moment a save's answer
// arrives is what made a saved screen keep its old figures (DECISIONS 0071);
// the header reads the note on its own tick instead.
export function noteDrawn(key: string, at: number): void {
  drawn.set(key, at);
}
export function drawnAt(key: string): number | undefined {
  return drawn.get(key);
}

/** Below this a screen counts as current and nothing is said. */
export const QUIET_MS = 60_000;

/** "2 minutes ago"; null while the screen is under a minute old. */
export function ageText(ms: number): string | null {
  if (!(ms >= QUIET_MS)) return null;
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return minutes === 1 ? "1 minute ago" : `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours === 1 ? "1 hour ago" : `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "1 day ago" : `${days} days ago`;
}

function header(input: RequestInfo | URL, init: RequestInit | undefined, name: string) {
  const request = typeof Request !== "undefined" && input instanceof Request ? input : null;
  const headers = init?.headers;
  if (headers instanceof Headers) return headers.get(name);
  if (headers) {
    const pairs = Array.isArray(headers) ? headers : Object.entries(headers);
    const found = pairs.find(([key]) => key.toLowerCase() === name);
    if (found) return String(found[1]);
  }
  return request?.headers.get(name) ?? null;
}

/**
 * `fetch`, noting when a screen's data arrives: a screen asked for by the tool
 * (GET with the `rsc` header) is noted under its own address; a save (a
 * server action) draws the open screen again, so it is noted under the
 * address the person is on (`here`). Nothing else is touched or changed.
 */
export function notingFetch(
  plain: FetchLike,
  here: () => string,
  now: () => number = Date.now,
): FetchLike {
  return async (input, init) => {
    const response = await plain(input, init);
    try {
      if (!response.ok) return response;
      const request = typeof Request !== "undefined" && input instanceof Request ? input : null;
      const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
      if (method === "GET" && header(input, init, "rsc") !== null) {
        if (header(input, init, "next-router-prefetch") !== null) return response;
        const asked = request ? request.url : String(input);
        noteDrawn(screenKey(response.redirected && response.url ? response.url : asked), now());
      } else if (method === "POST" && header(input, init, "next-action") !== null) {
        noteDrawn(screenKey(here()), now());
      }
    } catch {
      // noting must never break a request
    }
    return response;
  };
}
