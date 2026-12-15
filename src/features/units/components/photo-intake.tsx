"use client";

// Photo intake (screen 5): choose the photographer's whole folder → folders
// matched to units (shared names like NB-064A-B go to each unit) → fix the
// ones that matched nothing → Units check lists → upload.
import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, FolderOpen, Upload, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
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
import { checkLists, checkListsCsv, matchFolders } from "@/lib/import/photo-match";
import { saveFile } from "@/lib/photos/browser";
import type { IntakeData } from "../queries";
import { PHOTO_TYPES, sourceKey, uploadPhotos, type UploadState } from "./uploader";

type Picked = { path: string; file: File };

export function PhotoIntake({ cycleId, data }: { cycleId: string; data: IntakeData }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<Picked[]>([]);
  const [manual, setManual] = useState<Record<string, string[]>>({});
  const [states, setStates] = useState<UploadState[]>([]);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [running, setRunning] = useState(false);
  // grows as photos upload (the upload queue adds to it)
  const [uploaded] = useState(() => new Set(data.uploaded));

  const unitById = useMemo(() => new Map(data.units.map((u) => [u.id, u])), [data.units]);
  const folders = useMemo(
    () => matchFolders(data.units, files, manual),
    [data.units, files, manual],
  );
  const lists = useMemo(
    () => checkLists(data.units, folders, new Set(data.withPhotos)),
    [data.units, folders, data.withPhotos],
  );
  const queue = useMemo(
    () =>
      folders.flatMap((g) =>
        g.files.flatMap((f) => {
          const unitIds = g.byFile.get(f) ?? [];
          return unitIds.length ? [{ file: f.file, sourcePath: f.path, unitIds }] : [];
        }),
      ),
    [folders],
  );
  const alreadyThere = queue.filter((q) => uploaded.has(sourceKey(q))).length;
  const doneCount = states.filter((s) => s === "done" || s === "skipped").length;
  const failed = states.flatMap((s, i) => (s === "failed" ? [i] : []));

  function choose(list: FileList | null) {
    if (!list) return;
    const picked = [...list]
      .filter((f) => PHOTO_TYPES.test(f.name))
      .map((file) => ({ file, path: file.webkitRelativePath || file.name }));
    if (!picked.length) {
      toast.error("No photos (.jpg, .png, .webp) in that folder.");
      return;
    }
    setFiles(picked);
    setManual({});
    setStates([]);
    setErrors({});
  }

  async function upload(only?: number[]) {
    const indexes = only ?? queue.map((_, i) => i);
    if (!indexes.length) return;
    setRunning(true);
    if (!only) setStates(queue.map(() => "waiting"));
    try {
      const counts = await uploadPhotos(
        indexes.map((i) => queue[i]!),
        cycleId,
        data.settings,
        uploaded,
        (k, state, error) => {
          const i = indexes[k]!;
          setStates((prev) => {
            const next = [...prev];
            next[i] = state;
            return next;
          });
          if (error) setErrors((prev) => ({ ...prev, [i]: error }));
        },
      );
      if (counts.failed) {
        toast.error(`${counts.failed} photo(s) did not upload. Try them again below.`);
      } else {
        toast.success(
          `${counts.done} photo(s) uploaded${counts.skipped ? `, ${counts.skipped} were already there` : ""}.`,
        );
      }
      router.refresh();
    } finally {
      setRunning(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>1. Choose the photos folder</CardTitle>
          <CardDescription>
            The photographer&apos;s whole folder: each sub-folder (or photo) named like a unit goes
            to that unit. A name like NB-064A-B goes to NB-064A and NB-064B. Use Edge or Chrome on a
            laptop.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          <Button onClick={() => input.current?.click()} disabled={running}>
            <FolderOpen /> Choose folder
          </Button>
          <input
            ref={input}
            type="file"
            multiple
            className="hidden"
            data-testid="photo-folder"
            {...({ webkitdirectory: "", directory: "" } as Record<string, string>)}
            onChange={(e) => {
              choose(e.target.files);
              e.target.value = "";
            }}
          />
          {files.length ? (
            <p className="text-sm text-muted-foreground" data-testid="intake-summary">
              {files.length} photos in {folders.length} folder{folders.length === 1 ? "" : "s"};{" "}
              {queue.length} match a unit
              {alreadyThere ? ` (${alreadyThere} already uploaded)` : ""}.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {files.length ? (
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-4">
            <div className="space-y-1.5">
              <CardTitle>2. Units check</CardTitle>
              <CardDescription>
                {lists.noPhotos.length || lists.notInExcel.length
                  ? `${lists.noPhotos.length + lists.notInExcel.length} to look at.`
                  : "Every unit has photos and every folder matched."}
              </CardDescription>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                saveFile(
                  new Blob([checkListsCsv(lists)], { type: "text/csv;charset=utf-8" }),
                  "Units check.csv",
                )
              }
            >
              <Download /> Download the lists
            </Button>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-medium" data-testid="no-photos-title">
                In the Excel, no photos ({lists.noPhotos.length})
              </h3>
              <ul className="max-h-72 space-y-1 overflow-auto text-sm" data-testid="no-photos">
                {lists.noPhotos.map((u) => (
                  <li key={u.id}>
                    <span className="font-medium">{u.unit_code}</span>{" "}
                    <span className="text-muted-foreground">{u.project}</span>
                  </li>
                ))}
                {!lists.noPhotos.length ? (
                  <li className="text-muted-foreground">Every unit in the Excel has photos.</li>
                ) : null}
              </ul>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-medium" data-testid="not-in-excel-title">
                In the photos, not in the Excel ({lists.notInExcel.length})
              </h3>
              <ul className="max-h-72 space-y-1 overflow-auto text-sm" data-testid="not-in-excel">
                {lists.notInExcel.map((r) => (
                  <li key={`${r.where}|${r.name}`}>
                    <span className="font-medium">{r.name}</span>{" "}
                    <span className="text-muted-foreground">
                      {r.photos} photo{r.photos === 1 ? "" : "s"} · {r.where}
                    </span>
                  </li>
                ))}
                {!lists.notInExcel.length ? (
                  <li className="text-muted-foreground">Every photo folder matched a unit.</li>
                ) : null}
              </ul>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {files.length ? (
        <Card>
          <CardHeader>
            <CardTitle>3. Folders</CardTitle>
            <CardDescription>
              Choose the unit(s) for each folder: a folder can go to several units (its photos are
              used for each), and a unit can be taken off with ×.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Table data-testid="folders">
              <TableHeader>
                <TableRow>
                  <TableHead>Folder</TableHead>
                  <TableHead className="text-right">Photos</TableHead>
                  <TableHead>Unit(s)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {folders.map((g) => {
                  const byName = g.unitIds.length ? 0 : g.files.length - g.looseFiles.length;
                  return (
                    <TableRow key={g.dir}>
                      <TableCell className="max-w-80 truncate font-mono text-xs" title={g.dir}>
                        {g.dir || "(top folder)"}
                      </TableCell>
                      <TableCell className="text-right">{g.files.length}</TableCell>
                      <TableCell className="whitespace-normal">
                        <span className="flex flex-wrap items-center gap-1">
                          {g.unitIds.map((id) => (
                            <Badge
                              key={id}
                              variant="secondary"
                              className="gap-1"
                              data-testid="folder-unit"
                            >
                              {unitById.get(id)?.unit_code}
                              <button
                                type="button"
                                aria-label={`Remove ${unitById.get(id)?.unit_code} from ${g.dir || "the top folder"}`}
                                className="hover:text-destructive"
                                onClick={() =>
                                  setManual((m) => {
                                    const next = { ...m };
                                    const left = g.unitIds.filter((u) => u !== id);
                                    if (left.length) next[g.dir] = left;
                                    // nothing left: back to what the name matched
                                    else delete next[g.dir];
                                    return next;
                                  })
                                }
                              >
                                <X className="size-3" />
                              </button>
                            </Badge>
                          ))}
                          {!g.unitIds.length && byName ? (
                            <span className="text-xs text-muted-foreground">
                              {byName} matched by photo name
                            </span>
                          ) : null}
                          {g.unitIds.length < 26 ? (
                            <select
                              aria-label={`Unit for ${g.dir || "the top folder"}`}
                              className="h-8 rounded-md border bg-background px-2 text-sm"
                              value=""
                              onChange={(e) => {
                                const id = e.target.value;
                                if (!id) return;
                                setManual((m) => ({ ...m, [g.dir]: [...g.unitIds, id] }));
                              }}
                            >
                              <option value="">
                                {g.unitIds.length ? "Add another unit…" : "Choose unit…"}
                              </option>
                              {data.units
                                .filter((u) => !g.unitIds.includes(u.id))
                                .map((u) => (
                                  <option key={u.id} value={u.id}>
                                    {u.unit_code} — {u.project}
                                  </option>
                                ))}
                            </select>
                          ) : null}
                          {manual[g.dir] ? (
                            <button
                              type="button"
                              className="text-xs text-muted-foreground underline"
                              onClick={() =>
                                setManual((m) => {
                                  const next = { ...m };
                                  delete next[g.dir];
                                  return next;
                                })
                              }
                            >
                              undo
                            </button>
                          ) : null}
                        </span>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {files.length ? (
        <Card>
          <CardHeader>
            <CardTitle>4. Upload</CardTitle>
            <CardDescription>
              Photos are kept up to {data.settings.maxEdge} px
              {data.settings.keepOriginals ? " (originals kept)" : ""}. Photos already uploaded are
              skipped, so a stopped upload can be started again.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => upload()} disabled={running || !queue.length}>
                <Upload /> {running ? "Uploading…" : `Upload ${queue.length} photos`}
              </Button>
              {failed.length && !running ? (
                <Button variant="outline" onClick={() => upload(failed)}>
                  Try the {failed.length} failed again
                </Button>
              ) : null}
            </div>
            {states.length ? (
              <div className="space-y-1" data-testid="upload-progress">
                <div className="h-2 overflow-hidden rounded bg-muted">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${(doneCount / Math.max(1, queue.length)) * 100}%` }}
                  />
                </div>
                <p className="text-sm text-muted-foreground">
                  {doneCount} of {queue.length} done
                  {failed.length ? `, ${failed.length} failed` : ""}.
                </p>
                {failed.length ? (
                  <ul className="text-sm text-destructive">
                    {failed.slice(0, 20).map((i) => (
                      <li key={i}>
                        {queue[i]?.sourcePath}: {errors[i] ?? "failed"}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
