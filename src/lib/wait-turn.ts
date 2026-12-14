// When the hosting plan refuses a screen (many people in the same minute), the
// browser used to fall back to a full reload and land on the host's error
// page. Here the request for the screen waits a few seconds and asks again,
// several times: people take turns without doing anything (plan 057,
// DECISIONS 0070). Reads only: a save is never repeated here (a refused save
// may have been recorded; the progress box has its own careful second try).

/** Seconds waited before each new try; each person's are spread at random. */
export const TURN_WAITS = [3, 5, 8, 12, 16];
/** The random part added to each wait, in seconds. */
export const TURN_SPREAD = 4;

type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

function header(headers: HeadersInit | undefined, name: string): string | null {
  if (!headers) return null;
  if (headers instanceof Headers) return headers.get(name);
  const pairs = Array.isArray(headers) ? headers : Object.entries(headers);
  const found = pairs.find(([key]) => key.toLowerCase() === name);
  return found ? String(found[1]) : null;
}

/** A read of a screen's data by the tool itself: the only kind that waits its turn. */
export function isScreenRead(input: RequestInfo | URL, init?: RequestInit): boolean {
  const request = typeof Request !== "undefined" && input instanceof Request ? input : null;
  const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
  if (method !== "GET") return false;
  return (header(init?.headers, "rsc") ?? request?.headers.get("rsc") ?? null) !== null;
}

/** The host's refusal: 503 (its "error 1102"), never an answer of the tool's own. */
export function isRefusal(response: Response): boolean {
  return response.status === 503;
}

/**
 * `fetch`, with the waiting. `pause` waits the given milliseconds (resolving
 * false when the request was given up meanwhile); `tell` is told when a wait
 * starts (true) and when the screen is through or given up (false).
 */
export function waitingFetch(
  plain: FetchLike,
  tell: (waiting: boolean) => void,
  pause: (ms: number, signal?: AbortSignal | null) => Promise<boolean>,
  random: () => number = Math.random,
): FetchLike {
  return async (input, init) => {
    if (!isScreenRead(input, init)) return plain(input, init);
    let response = await plain(input, init);
    let told = false;
    try {
      for (const seconds of TURN_WAITS) {
        if (!isRefusal(response)) break;
        if (!told) tell(true);
        told = true;
        const still = await pause((seconds + random() * TURN_SPREAD) * 1000, init?.signal);
        if (!still) break;
        response = await plain(input, init);
      }
    } finally {
      if (told) tell(false);
    }
    return response;
  };
}
