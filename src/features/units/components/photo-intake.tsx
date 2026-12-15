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
import {
  checkLists,
  checkListsCsv,
  matchFolders,
  resolveUnitCodes,
} from "@/lib/import/photo-match";
import { naturalCompare } from "@/lib/merge";
import { saveFile } from "@/lib/photos/browser";
import type { IntakeData } from "../queries";
import { PHOTO_TYPES, sourceKey, uploadPhotos, type UploadState } from "./uploader";

type Picked = { path: string; file: File };
type FolderShow = "all" | "none" | "some";

const TOP = "(top folder)";
/** units one photo can go to (the upload's limit) */
const MAX_UNITS = 26;
/** rows shown in each check list before "find them above" */
const SHOW = 300;

/** Loose find: case, spaces, dashes and underscores do not count. */
function found(text: string, query: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[\s_-]/g, "");
  return norm(text).includes(norm(query));
}

/** A folder some of whose photos go to no unit. */
function needsUnit(g: { unitIds: string[]; looseFiles: unknown[] }): boolean {
  return !g.unitIds.length && g.looseFiles.length > 0;
}

/**
 * Text box with a list to pick from (a datalist: typing filters it). Picking
 * from the list adds at once; typed text is added with Enter or Add.
 */
function PickInput({
  label,
  list,
  placeholder,
  onPick,
}: {
  label: string;
  list: string;
  placeholder: string;
  onPick: (text: string) => boolean;
}) {
  const [text, setText] = useState("");
  function submit(value: string) {
    if (value.trim() && onPick(value.trim())) setText("");
  }
  return (
    <span className="inline-flex items-center gap-1">
      <input
        aria-label={label}
        list={list}
        placeholder={placeholder}
        className="h-8 w-44 rounded-md border bg-background px-2 text-sm"
        value={text}
        onChange={(e) => {
          const value = e.target.value;
          setText(value);
          // a pick from the list is not typing (no inputType, or a replacement)
          const kind = (e.nativeEvent as InputEvent).inputType;
          if (!kind || kind === "insertReplacementText") submit(value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submit(text);
          }
        }}
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={!text.trim()}
        onClick={() => submit(text)}
      >
        Add
      </Button>
    </span>
  );
}

export function PhotoIntake({ cycleId, data }: { cycleId: string; data: IntakeData }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<Picked[]>([]);
  const [manual, setManual] = useState<Record<string, string[]>>({});
  const [states, setStates] = useState<UploadState[]>([]);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [running, setRunning] = useState(false);
  const [noQuery, setNoQuery] = useState("");
  const [noProject, setNoProject] = useState("");
  const [nieQuery, setNieQuery] = useState("");
  const [folderQuery, setFolderQuery] = useState("");
  const [folderShow, setFolderShow] = useState<FolderShow>("all");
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
  const folderByDir = useMemo(() => new Map(folders.map((g) => [g.dir, g])), [folders]);
  const projects = useMemo(
    () => [...new Set(data.units.map((u) => u.project))].sort(naturalCompare),
    [data.units],
  );
  // units that will have a photo (already, or from this folder)
  const got = useMemo(() => {
    const noPhotos = new Set(lists.noPhotos.map((u) => u.id));
    return new Set(data.units.filter((u) => !noPhotos.has(u.id)).map((u) => u.id));
  }, [data.units, lists.noPhotos]);
  // units with no photos first, so they are easy to find
  const unitOptions = useMemo(
    () => [...lists.noPhotos, ...data.units.filter((u) => got.has(u.id))],
    [lists.noPhotos, data.units, got],
  );
  // folders with no unit first
  const folderOptions = useMemo(
    () => [...folders.filter(needsUnit), ...folders.filter((g) => !needsUnit(g))],
    [folders],
  );
  const needUnit = folders.filter(needsUnit).length;
  const noShown = lists.noPhotos.filter(
    (u) =>
      (!noProject || u.project === noProject) &&
      (found(u.unit_code, noQuery) || found(u.project, noQuery)),
  );
  const nieShown = lists.notInExcel.filter(
    (r) => found(r.name, nieQuery) || found(r.where, nieQuery),
  );
  const foldersShown = folders.filter(
    (g) =>
      (folderShow === "all" || (folderShow === "none") === needsUnit(g)) &&
      (found(g.dir, folderQuery) ||
        g.unitIds.some((id) => found(unitById.get(id)?.unit_code ?? "", folderQuery))),
  );

  /** Typed or picked unit codes → added to the folder's units. */
  function addUnits(dir: string, text: string): boolean {
    const { unitIds, unknown } = resolveUnitCodes(text, data.units);
    if (unknown.length) toast.error(`Not a unit of this cycle: ${unknown.join(", ")}`);
    if (!unitIds.length) return false;
    const current = folderByDir.get(dir)?.unitIds ?? [];
    const next = [...new Set([...current, ...unitIds])];
    if (next.length > MAX_UNITS) toast.error(`A folder can go to ${MAX_UNITS} units at most.`);
    setManual((m) => ({ ...m, [dir]: next.slice(0, MAX_UNITS) }));
    return !unknown.length;
  }

  /** A picked folder → the unit is added to its units. */
  function giveFolder(unitId: string, text: string): boolean {
    const g = folderByDir.get(text === TOP ? "" : text);
    if (!g) {
      toast.error(`No folder "${text}": pick one from the list.`);
      return false;
    }
    if (g.unitIds.length >= MAX_UNITS) {
      toast.error(`A folder can go to ${MAX_UNITS} units at most.`);
      return false;
    }
    if (!g.unitIds.includes(unitId)) setManual((m) => ({ ...m, [g.dir]: [...g.unitIds, unitId] }));
    return true;
  }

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
                  ? `${lists.noPhotos.length + lists.notInExcel.length} to look at. Give a unit a folder, or a folder its unit(s), right here.`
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
            <div className="space-y-2">
              <h3 className="text-sm font-medium" data-testid="no-photos-title">
                In the Excel, no photos ({lists.noPhotos.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                <input
                  aria-label="Find a unit with no photos"
                  placeholder="Find unit…"
                  className="h-8 w-40 rounded-md border bg-background px-2 text-sm"
                  value={noQuery}
                  onChange={(e) => setNoQuery(e.target.value)}
                />
                <select
                  aria-label="Project of the units with no photos"
                  className="h-8 rounded-md border bg-background px-2 text-sm"
                  value={noProject}
                  onChange={(e) => setNoProject(e.target.value)}
                >
                  <option value="">All projects</option>
                  {projects.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                {noShown.length !== lists.noPhotos.length ? (
                  <span className="self-center text-xs text-muted-foreground">
                    {noShown.length} shown
                  </span>
                ) : null}
              </div>
              <ul className="max-h-96 space-y-1 overflow-auto text-sm" data-testid="no-photos">
                {noShown.slice(0, SHOW).map((u) => (
                  <li key={u.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <span className="font-medium">{u.unit_code}</span>{" "}
                      <span className="text-muted-foreground">{u.project}</span>
                    </span>
                    <PickInput
                      label={`Folder for ${u.unit_code}`}
                      list="intake-folders"
                      placeholder="Give a folder…"
                      onPick={(text) => giveFolder(u.id, text)}
                    />
                  </li>
                ))}
                {noShown.length > SHOW ? (
                  <li className="text-muted-foreground">
                    {noShown.length - SHOW} more: find them above.
                  </li>
                ) : null}
                {!lists.noPhotos.length ? (
                  <li className="text-muted-foreground">Every unit in the Excel has photos.</li>
                ) : !noShown.length ? (
                  <li className="text-muted-foreground">No unit matches the filter.</li>
                ) : null}
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-medium" data-testid="not-in-excel-title">
                In the photos, not in the Excel ({lists.notInExcel.length})
              </h3>
              <div className="flex flex-wrap gap-2">
                <input
                  aria-label="Find a folder not in the Excel"
                  placeholder="Find folder…"
                  className="h-8 w-40 rounded-md border bg-background px-2 text-sm"
                  value={nieQuery}
                  onChange={(e) => setNieQuery(e.target.value)}
                />
                {nieShown.length !== lists.notInExcel.length ? (
                  <span className="self-center text-xs text-muted-foreground">
                    {nieShown.length} shown
                  </span>
                ) : null}
              </div>
              <ul className="max-h-96 space-y-1 overflow-auto text-sm" data-testid="not-in-excel">
                {nieShown.slice(0, SHOW).map((r) => (
                  <li
                    key={`${r.where}|${r.name}`}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>
                      <span className="font-medium">{r.name}</span>{" "}
                      <span className="text-muted-foreground">
                        {r.photos} photo{r.photos === 1 ? "" : "s"} · {r.where}
                      </span>
                    </span>
                    {r.dir !== undefined ? (
                      <PickInput
                        label={`Unit for ${r.dir || "the top folder"} (check list)`}
                        list="intake-units"
                        placeholder="Give unit(s)…"
                        onPick={(text) => addUnits(r.dir!, text)}
                      />
                    ) : null}
                  </li>
                ))}
                {nieShown.length > SHOW ? (
                  <li className="text-muted-foreground">
                    {nieShown.length - SHOW} more: find them above.
                  </li>
                ) : null}
                {!lists.notInExcel.length ? (
                  <li className="text-muted-foreground">Every photo folder matched a unit.</li>
                ) : !nieShown.length ? (
                  <li className="text-muted-foreground">No folder matches the filter.</li>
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
              Type or pick the unit(s) for each folder: several codes can be typed at once (comma
              between them), a folder can go to several units (its photos are used for each), and a
              unit can be taken off with ×.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Find a folder or unit"
                placeholder="Find folder or unit…"
                className="h-8 w-52 rounded-md border bg-background px-2 text-sm"
                value={folderQuery}
                onChange={(e) => setFolderQuery(e.target.value)}
              />
              <select
                aria-label="Which folders"
                className="h-8 rounded-md border bg-background px-2 text-sm"
                value={folderShow}
                onChange={(e) => setFolderShow(e.target.value as FolderShow)}
              >
                <option value="all">All folders ({folders.length})</option>
                <option value="none">No unit yet ({needUnit})</option>
                <option value="some">With a unit ({folders.length - needUnit})</option>
              </select>
              {foldersShown.length !== folders.length ? (
                <span className="text-xs text-muted-foreground">{foldersShown.length} shown</span>
              ) : null}
            </div>
            <Table data-testid="folders">
              <TableHeader>
                <TableRow>
                  <TableHead>Folder</TableHead>
                  <TableHead className="text-right">Photos</TableHead>
                  <TableHead>Unit(s)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {foldersShown.map((g) => {
                  const byName = g.unitIds.length ? 0 : g.files.length - g.looseFiles.length;
                  return (
                    <TableRow key={g.dir}>
                      <TableCell className="max-w-80 truncate font-mono text-xs" title={g.dir}>
                        {g.dir || TOP}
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
                          {g.unitIds.length < MAX_UNITS ? (
                            <PickInput
                              label={`Unit for ${g.dir || "the top folder"}`}
                              list="intake-units"
                              placeholder={g.unitIds.length ? "Add another unit…" : "Choose unit…"}
                              onPick={(text) => addUnits(g.dir, text)}
                            />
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
                {!foldersShown.length ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-muted-foreground">
                      No folder matches the filter.
                    </TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
            <datalist id="intake-units">
              {unitOptions.map((u) => (
                <option key={u.id} value={u.unit_code}>
                  {u.project}
                  {got.has(u.id) ? "" : " · no photos"}
                </option>
              ))}
            </datalist>
            <datalist id="intake-folders">
              {folderOptions.map((g) => (
                <option key={g.dir} value={g.dir || TOP}>
                  {g.files.length} photo{g.files.length === 1 ? "" : "s"}
                  {g.unitIds.length
                    ? ` · ${g.unitIds.map((id) => unitById.get(id)?.unit_code).join(", ")}`
                    : " · no unit yet"}
                </option>
              ))}
            </datalist>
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
