"use client";

// Converted files (screen 9): drop what `Convert to PDF and JPEG.bat` made —
// `GV-63 Newsletter.pdf` and `.jpg` — and each pair goes to its unit.
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FileUp, FolderOpen, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { groupConverted } from "@/lib/import/converted-match";
import { uploadConverted } from "./journey";

export type ConvertUnit = { id: string; unit_code: string; canReceive: boolean; why: string };

export function ConvertedIntake({ cycleId, units }: { cycleId: string; units: ConvertUnit[] }) {
  const router = useRouter();
  const filesInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [done, setDone] = useState<Record<string, string>>({});
  const [running, setRunning] = useState(false);

  const byId = useMemo(() => new Map(units.map((u) => [u.id, u])), [units]);
  const { pairs, unmatched } = useMemo(() => groupConverted(units, files), [units, files]);
  const ready = pairs.filter((p) => byId.get(p.unitId)?.canReceive);

  function choose(list: FileList | null) {
    if (!list) return;
    const picked = [...list].filter((f) => /\.(pdf|jpe?g)$/i.test(f.name));
    if (!picked.length) {
      toast.error("No PDF or JPEG files there.");
      return;
    }
    setFiles(picked);
    setDone({});
  }

  async function upload() {
    setRunning(true);
    let failed = 0;
    await uploadConverted(
      ready.map((p) => ({ unitId: p.unitId, pdf: p.pdf, jpg: p.jpg })),
      cycleId,
      (unitId, error) => {
        if (error) failed++;
        setDone((d) => ({ ...d, [unitId]: error ?? "ok" }));
      },
    );
    setRunning(false);
    if (failed) toast.error(`${failed} unit(s) failed. See the list.`);
    else toast.success(`Converted files saved for ${ready.length} unit(s).`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Drop the converted files</CardTitle>
          <CardDescription>
            Unzip the PPTX download, double-click “Convert to PDF and JPEG.bat” (it uses PowerPoint
            on this laptop), then choose the folder or the PDF and JPEG files here.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button onClick={() => folderInput.current?.click()} disabled={running}>
            <FolderOpen /> Choose folder
          </Button>
          <Button variant="outline" onClick={() => filesInput.current?.click()} disabled={running}>
            <FileUp /> Choose files
          </Button>
          <input
            ref={folderInput}
            type="file"
            multiple
            className="hidden"
            data-testid="converted-folder"
            {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
            onChange={(e) => {
              choose(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={filesInput}
            type="file"
            multiple
            accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg"
            className="hidden"
            data-testid="converted-files"
            onChange={(e) => {
              choose(e.target.files);
              e.target.value = "";
            }}
          />
        </CardContent>
      </Card>

      {files.length ? (
        <Card>
          <CardHeader>
            <CardTitle>
              {pairs.length} unit{pairs.length === 1 ? "" : "s"} matched
            </CardTitle>
            <CardDescription>
              A unit moves to Converted once it has both its PDF and its JPEG.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Table data-testid="converted-pairs">
              <TableHeader>
                <TableRow>
                  <TableHead>Unit</TableHead>
                  <TableHead>PDF</TableHead>
                  <TableHead>JPEG</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {pairs.map((p) => {
                  const u = byId.get(p.unitId)!;
                  const state = done[p.unitId];
                  return (
                    <TableRow key={p.unitId}>
                      <TableCell className="font-medium">{u.unit_code}</TableCell>
                      <TableCell>{p.pdf ? "✓" : "—"}</TableCell>
                      <TableCell>{p.jpg ? "✓" : "—"}</TableCell>
                      <TableCell className="text-sm">
                        {!u.canReceive ? (
                          <span className="text-amber-700 dark:text-amber-300">{u.why}</span>
                        ) : state === "ok" ? (
                          "Saved"
                        ) : state ? (
                          <span className="text-destructive">{state}</span>
                        ) : (
                          ""
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            {unmatched.length ? (
              <div>
                <h3 className="mb-1 text-sm font-medium">
                  Not matched to a unit ({unmatched.length})
                </h3>
                <ul className="text-sm text-muted-foreground" data-testid="converted-unmatched">
                  {unmatched.map((f) => (
                    <li key={f.webkitRelativePath || f.name}>{f.webkitRelativePath || f.name}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            <Button onClick={upload} disabled={running || !ready.length}>
              <Upload /> {running ? "Saving…" : `Save files for ${ready.length} unit(s)`}
            </Button>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
