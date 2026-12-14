"use client";

// A closed or archived cycle's units, read only: search, stage filter, and
// the PDFs of the shown units as one ZIP.
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { zipSync, type Zippable } from "fflate";
import Link from "@/components/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDay } from "@/lib/format";
import { saveFile } from "@/lib/photos/browser";
import { StageBadge } from "@/features/units/components/units-table";
import type { PastUnitRow } from "@/features/units/queries";

export function PastUnitsTable({
  cycleId,
  periodLabel,
  rows,
}: {
  cycleId: string;
  periodLabel: string;
  rows: PastUnitRow[];
}) {
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("");
  const [busy, setBusy] = useState(false);
  const labels = useMemo(() => [...new Set(rows.map((r) => r.stageLabel))].sort(), [rows]);
  const shown = rows.filter(
    (r) =>
      (!stage || r.stageLabel === stage) &&
      (!search ||
        `${r.unitCode} ${r.projectName}`.toLowerCase().includes(search.trim().toLowerCase())),
  );
  const pdfs = shown.flatMap((r) => (r.pdf ? [r.pdf] : []));

  async function downloadPdfs() {
    setBusy(true);
    try {
      const files: Zippable = {};
      for (const p of pdfs) {
        const r = await fetch(p.url);
        if (!r.ok)
          throw new Error(`${p.fileName} did not download. Reload the page and try again.`);
        files[p.fileName] = [new Uint8Array(await r.arrayBuffer()), { level: 0 }];
      }
      saveFile(
        new Blob([zipSync(files) as BlobPart], { type: "application/zip" }),
        `${periodLabel} newsletters (PDF).zip`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The download failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          aria-label="Search"
          placeholder="Search unit or project"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-xs"
        />
        <select
          aria-label="Stage"
          value={stage}
          onChange={(e) => setStage(e.target.value)}
          className="h-9 rounded-md border bg-background px-2 text-sm"
        >
          <option value="">All stages</option>
          {labels.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
        <span className="flex-1 text-sm text-muted-foreground">
          {shown.length} of {rows.length} units
        </span>
        <Button variant="outline" disabled={busy || pdfs.length === 0} onClick={downloadPdfs}>
          {busy
            ? "Downloading…"
            : `Download ${pdfs.length} PDF${pdfs.length === 1 ? "" : "s"} (ZIP)`}
        </Button>
      </div>
      <div className="overflow-x-auto rounded-md border">
        <table className="w-full text-sm" data-testid="past-units">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Unit</th>
              <th className="px-3 py-2 font-medium">Project</th>
              <th className="px-3 py-2 font-medium">Stage</th>
              <th className="px-3 py-2 font-medium">Sent</th>
              <th className="px-3 py-2 font-medium">PDF</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {shown.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2">
                  <Link
                    href={`/cycles/${cycleId}/units/${r.id}`}
                    className="font-medium hover:underline"
                  >
                    {r.unitCode}
                  </Link>
                </td>
                <td className="px-3 py-2">{r.projectName}</td>
                <td className="px-3 py-2">
                  {r.stage ? (
                    <StageBadge stage={r.stage} label={r.stageLabel} />
                  ) : (
                    <Badge variant="outline">{r.stageLabel}</Badge>
                  )}
                </td>
                <td className="px-3 py-2">{r.sentAt ? formatDay(r.sentAt) : "—"}</td>
                <td className="px-3 py-2">
                  {r.pdf ? (
                    <a
                      href={r.pdf.url}
                      target="_blank"
                      rel="noreferrer"
                      className="underline underline-offset-2"
                    >
                      Open
                    </a>
                  ) : (
                    "—"
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
