import { log } from "@/lib/log";

/** The short technical reason of a failed read: the database's code and message. */
export function reasonOf(error: unknown): string {
  if (error && typeof error === "object") {
    const e = error as { code?: unknown; message?: unknown; details?: unknown };
    const parts = [e.code, e.message, e.details].filter(
      (part): part is string => typeof part === "string" && part.length > 0,
    );
    if (parts.length > 0) return parts.join(" · ").slice(0, 400);
  }
  return String(error).slice(0, 400);
}

/**
 * Next's own redirect / not-found signals travel as thrown errors: a page that
 * catches a failed read must let those through.
 */
export function isNextSignal(error: unknown): boolean {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_");
}

/**
 * Shown in place of a page whose data could not be read, so the person sees
 * what failed (and can pass the reason on) instead of a blank error page.
 */
export function LoadProblem({ what, error }: { what: string; error: unknown }) {
  const reason = reasonOf(error);
  log.error(`Could not load ${what}`, { reason });
  return (
    <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-5">
      <p className="font-medium">{what} could not be loaded.</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Try again in a moment. If it keeps happening, send this line to whoever looks after the
        tool:
      </p>
      <p className="mt-2 rounded bg-background p-2 font-mono text-xs break-words">{reason}</p>
    </div>
  );
}
