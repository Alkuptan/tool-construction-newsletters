"use client";

// Archive… on a closed cycle (admin): shows what goes and what stays, then
// archives in small rounds with a running count (see archiveCycleStep).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { archiveCycleStep, archiveSummary } from "../actions";
import { archiveSummaryLines, type ArchiveSummary } from "../archive";

export function ArchiveCycleButton({ cycleId, label }: { cycleId: string; label: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [summary, setSummary] = useState<ArchiveSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [removed, setRemoved] = useState<number | null>(null);

  async function show() {
    setLoading(true);
    const result = await archiveSummary({ cycleId });
    setLoading(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setSummary(result.data);
    setRemoved(null);
    setOpen(true);
  }

  async function archive() {
    let count = 0;
    setRemoved(0);
    // a safety stop: far more rounds than any quarter needs
    for (let round = 0; round < 500; round++) {
      const result = await archiveCycleStep({ cycleId });
      if (!result.ok) {
        toast.error(`${result.error} Press Archive again to continue.`);
        setRemoved(null);
        return;
      }
      count += result.data.removed;
      setRemoved(count);
      if (result.data.done) {
        toast.success(`${label} archived. ${count} file${count === 1 ? "" : "s"} removed.`);
        setOpen(false);
        router.refresh();
        return;
      }
    }
  }

  const lines = summary ? archiveSummaryLines(summary) : null;
  const working = removed !== null;
  return (
    <>
      <Button size="sm" variant="outline" disabled={loading} onClick={show}>
        Archive…
      </Button>
      <Dialog open={open} onOpenChange={(o) => (!working ? setOpen(o) : undefined)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Archive {label}?</DialogTitle>
            <DialogDescription>
              This frees storage and cannot be undone: an archived cycle cannot be re-opened.
            </DialogDescription>
          </DialogHeader>
          {lines ? (
            <div className="space-y-3 text-sm" data-testid="archive-summary">
              <div>
                <p className="font-medium">Removed</p>
                {lines.removed.length ? (
                  <ul className="list-disc pl-5">
                    {lines.removed.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-muted-foreground">Nothing to remove.</p>
                )}
              </div>
              <div>
                <p className="font-medium">Kept</p>
                <ul className="list-disc pl-5">
                  {lines.kept.map((l) => (
                    <li key={l}>{l}</li>
                  ))}
                </ul>
              </div>
              {working ? (
                <p role="status">
                  Archiving… {removed} file{removed === 1 ? "" : "s"} removed
                </p>
              ) : null}
            </div>
          ) : null}
          <DialogFooter>
            <Button variant="outline" disabled={working} onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={working} onClick={archive}>
              Archive
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
