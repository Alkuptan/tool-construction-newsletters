"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { applyImport, closeCycle, discardImport, reopenCycle } from "../actions";

export function ApplyImportButtons({
  importId,
  canApply,
}: {
  importId: string;
  canApply: boolean;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        disabled={!canApply || isPending}
        onClick={() =>
          startTransition(async () => {
            const result = await applyImport({ importId });
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            toast.success("Applied. The cycle's units are updated.");
            router.push("/");
          })
        }
      >
        {isPending ? "Working…" : "Apply"}
      </Button>
      <Button
        variant="ghost"
        disabled={isPending}
        onClick={() =>
          startTransition(async () => {
            const result = await discardImport({ importId });
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            toast.success("Discarded. Nothing was changed.");
            router.push("/import");
          })
        }
      >
        Discard
      </Button>
    </div>
  );
}

export function CycleStateButton({
  cycleId,
  state,
  label,
}: {
  cycleId: string;
  state: "open" | "closed";
  label: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="outline"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          if (
            state === "open" &&
            !window.confirm(`Close ${label}? No more changes until it is re-opened.`)
          ) {
            return;
          }
          const result =
            state === "open" ? await closeCycle({ cycleId }) : await reopenCycle({ cycleId });
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success(state === "open" ? `${label} closed.` : `${label} re-opened.`);
          router.refresh();
        })
      }
    >
      {state === "open" ? "Close cycle" : "Re-open"}
    </Button>
  );
}
