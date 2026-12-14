"use client";

// Choose the quarter's Excel → it is read HERE, in the browser, by the
// adapter (the free host allows ~10 ms of work per request) → the units are
// staged on the server → the preview screen shows what would change.
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileSpreadsheet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AdapterResult } from "@/lib/import/excel-adapter";
import { stageImport } from "../actions";
import { periodLabelField } from "../schema";

export function ExcelUpload({ suggestedPeriod }: { suggestedPeriod: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [read, setRead] = useState<{ fileName: string; result: AdapterResult } | null>(null);
  const [period, setPeriod] = useState(suggestedPeriod ?? "");
  const [reading, setReading] = useState(false);
  const [isPending, startTransition] = useTransition();

  async function choose(file: File) {
    if (!/\.xlsx$/i.test(file.name)) {
      toast.error("Choose the Excel file (.xlsx).");
      return;
    }
    setReading(true);
    try {
      const { readUnitsWorkbook } = await import("@/lib/import/excel-adapter");
      const result = readUnitsWorkbook(new Uint8Array(await file.arrayBuffer()), file.name);
      setRead({ fileName: file.name, result });
      if (result.periodGuess) setPeriod(result.periodGuess);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The Excel could not be read.");
      setRead(null);
    } finally {
      setReading(false);
    }
  }

  function stage() {
    if (!read) return;
    const p = periodLabelField.safeParse(period);
    if (!p.success) {
      toast.error(p.error.issues[0]?.message ?? "Enter the period.");
      return;
    }
    startTransition(async () => {
      const { result, fileName } = read;
      const staged = await stageImport({
        fileName,
        periodLabel: p.data,
        units: result.units,
        figures: result.figures,
        sheets: result.sheets,
        duplicates: result.duplicates,
        warnings: result.warnings,
      });
      if (!staged.ok) {
        toast.error(staged.error);
        return;
      }
      router.push(`/import/${staged.data.id}`);
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => input.current?.click()} disabled={reading}>
          <FileSpreadsheet />
          {reading ? "Reading…" : "Choose the Excel"}
        </Button>
        <span className="text-sm text-muted-foreground">
          {read ? read.fileName : "The “Units for Photography” workbook, as it is."}
        </span>
        <input
          ref={input}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="hidden"
          data-testid="excel-file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void choose(file);
            e.target.value = "";
          }}
        />
      </div>

      {read ? (
        <div className="space-y-4 rounded-lg border p-4 text-sm">
          <p>
            {read.result.sheets.map((s) => `${s.name}: ${s.units} units`).join(" · ") ||
              "No unit sheets."}
            {read.result.figures.length ? ` · Per Project: ${read.result.figures.length} rows` : ""}
          </p>
          {read.result.warnings.map((w) => (
            <p key={w} className="text-amber-700 dark:text-amber-400">
              {w}
            </p>
          ))}
          <div className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="period">Period ({"{{Date}}"} on the newsletters)</Label>
              <Input
                id="period"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                placeholder="Q3-2026"
                className="w-40"
              />
            </div>
            <Button onClick={stage} disabled={isPending || read.result.units.length === 0}>
              {isPending ? "Checking…" : "Check the changes"}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
