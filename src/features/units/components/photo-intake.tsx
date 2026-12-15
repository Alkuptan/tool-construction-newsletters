"use client";

// Photo intake (screen 5), the unit board — after Extra Works Hub's photo
// picker: connect the photographer's folder once (remembered), see every
// unit with its photos as thumbnails straight from the laptop, give folders
// to units (or units to folders) by typing or picking, tick only the photos
// to use, and upload just those. Matching keeps the owner's rules
// (`matchFolders`); the two Units check lists are the "No photos" and "Not in
// the Excel" views, and can still be downloaded.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, FolderOpen, RefreshCw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { foldersByUnit, photosByUnit } from "@/lib/import/intake-board";
import {
  checkLists,
  checkListsCsv,
  matchFolders,
  resolveUnitCodes,
} from "@/lib/import/photo-match";
import { naturalCompare } from "@/lib/merge";
import { saveFile } from "@/lib/photos/browser";
import {
  MAX_PHOTOS,
  chooseFolder,
  folderBrowsingSupported,
  folderPermission,
  readPhotoTree,
  recallFolder,
  rememberFolder,
  requestFolderPermission,
  type FsDirectoryHandle,
} from "@/lib/photos/folder";
import { clearThumbnails } from "@/lib/photos/thumbs";
import { cn } from "@/lib/utils";
import type { IntakeData } from "../queries";
import { FolderCard, TOP, UnitCard, type Picked, type UnitStatus } from "./intake/cards";
import { PHOTO_TYPES, sourceKey, uploadPhotos, type UploadState } from "./uploader";

type View = "units" | "none" | "ready" | "folders" | "unmatched";

type Source =
  | { kind: "loading" }
  | { kind: "none" }
  | { kind: "permission"; handle: FsDirectoryHandle }
  | { kind: "reading"; name: string; count: number }
  | { kind: "ready"; name: string; handle: FsDirectoryHandle | null; truncated: boolean };

/** a photo can go to this many units at most (the upload's limit) */
const MAX_UNITS = 26;
/** cards shown before "Show more" */
const PAGE = 24;

/** Loose find: case, spaces, dashes and underscores do not count. */
function found(text: string, query: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[\s_-]/g, "");
  return norm(text).includes(norm(query));
}

export function PhotoIntake({ cycleId, data }: { cycleId: string; data: IntakeData }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<Source>({ kind: "loading" });
  const [files, setFiles] = useState<Picked[]>([]);
  const [manual, setManual] = useState<Record<string, string[]>>({});
  const [unticked, setUnticked] = useState<Set<string>>(new Set());
  const [view, setView] = useState<View>("units");
  const [query, setQuery] = useState("");
  const [project, setProject] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [states, setStates] = useState<UploadState[]>([]);
  const [errors, setErrors] = useState<Record<number, string>>({});
  const [running, setRunning] = useState(false);
  // grows as photos upload (the upload queue adds to it)
  const [uploaded] = useState(() => new Set(data.uploaded));
  const [, rerender] = useState(0);
  // known only in the browser (false while the server draws the page)
  const supported = useSyncExternalStore(
    () => () => {},
    folderBrowsingSupported,
    () => false,
  );

  const loadFiles = useCallback((picked: Picked[], next: Source) => {
    clearThumbnails();
    setFiles(picked);
    setManual({});
    setUnticked(new Set());
    setStates([]);
    setErrors({});
    setShown(PAGE);
    setSource(next);
  }, []);

  const read = useCallback(
    async (handle: FsDirectoryHandle) => {
      setSource({ kind: "reading", name: handle.name, count: 0 });
      try {
        const { files: picked, truncated } = await readPhotoTree(handle, (count) =>
          setSource({ kind: "reading", name: handle.name, count }),
        );
        if (truncated) {
          toast.error(
            `More than ${MAX_PHOTOS.toLocaleString()} photos: connect the quarter's folder, not a whole drive.`,
          );
        }
        loadFiles(picked, { kind: "ready", name: handle.name, handle, truncated });
      } catch {
        toast.error("That folder could not be read. Connect it again.");
        setSource({ kind: "none" });
      }
    },
    [loadFiles],
  );

  // the folder connected last time opens by itself (or after one click)
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const handle = await recallFolder();
      if (cancelled) return;
      if (!handle) return setSource({ kind: "none" });
      if ((await folderPermission(handle)) === "granted") await read(handle);
      else if (!cancelled) setSource({ kind: "permission", handle });
    })();
    return () => {
      cancelled = true;
    };
  }, [read]);

  useEffect(() => () => clearThumbnails(), []);

  async function connect() {
    const handle = await chooseFolder();
    if (!handle) return;
    if (!(await rememberFolder(handle)))
      toast.info("Using that folder now; this browser will ask for it again next time.");
    await read(handle);
  }

  function choose(list: FileList | null) {
    if (!list) return;
    const picked = [...list]
      .filter((f) => PHOTO_TYPES.test(f.name))
      .map((file) => ({ file, path: file.webkitRelativePath || file.name }));
    if (!picked.length) {
      toast.error("No photos (.jpg, .png, .webp) in that folder.");
      return;
    }
    const name = picked[0]!.path.split("/")[0] ?? "folder";
    loadFiles(picked, { kind: "ready", name, handle: null, truncated: false });
  }

  // —— matching (the owner's rules) and what follows from it ——
  const unitById = useMemo(() => new Map(data.units.map((u) => [u.id, u])), [data.units]);
  const folders = useMemo(
    () => matchFolders(data.units, files, manual),
    [data.units, files, manual],
  );
  const folderByDir = useMemo(() => new Map(folders.map((g) => [g.dir, g])), [folders]);
  const lists = useMemo(
    () => checkLists(data.units, folders, new Set(data.withPhotos)),
    [data.units, folders, data.withPhotos],
  );
  const unitPhotos = useMemo(() => photosByUnit(folders), [folders]);
  const unitFolders = useMemo(() => foldersByUnit(folders), [folders]);
  const isUploaded = useCallback(
    (p: Picked) => uploaded.has(sourceKey({ sourcePath: p.path, file: p.file })),
    [uploaded],
  );
  const isTicked = useCallback((path: string) => !unticked.has(path), [unticked]);

  const matched = useMemo(
    () =>
      folders.flatMap((g) =>
        g.files.flatMap((f) => {
          const unitIds = g.byFile.get(f) ?? [];
          return unitIds.length ? [{ file: f.file, sourcePath: f.path, unitIds }] : [];
        }),
      ),
    [folders],
  );
  const queue = useMemo(
    () => matched.filter((q) => !unticked.has(q.sourcePath)),
    [matched, unticked],
  );
  const alreadyThere = matched.filter((q) => uploaded.has(sourceKey(q))).length;
  const toUpload = queue.filter((q) => !uploaded.has(sourceKey(q))).length;
  const doneCount = states.filter((s) => s === "done" || s === "skipped").length;
  const failed = states.flatMap((s, i) => (s === "failed" ? [i] : []));

  const noPhotos = useMemo(() => new Set(lists.noPhotos.map((u) => u.id)), [lists.noPhotos]);
  const statusOf = useCallback(
    (id: string): UnitStatus => {
      if (noPhotos.has(id)) return "none";
      const fresh = (unitPhotos.get(id) ?? []).some(
        (p) => !unticked.has(p.file.path) && !isUploaded(p.file),
      );
      return fresh ? "new" : "has";
    },
    [noPhotos, unitPhotos, unticked, isUploaded],
  );
  const projects = useMemo(
    () => [...new Set(data.units.map((u) => u.project))].sort(naturalCompare),
    [data.units],
  );
  const unmatchedFolders = folders.filter((g) => !g.unitIds.length && g.looseFiles.length);
  const readyUnits = data.units.filter((u) => statusOf(u.id) === "new");

  // —— changes ——
  function setUnits(dir: string, ids: string[]) {
    setManual((m) => ({ ...m, [dir]: ids }));
  }

  /** Typed or picked unit codes → added to the folder's units. */
  function addUnits(dir: string, text: string): boolean {
    const { unitIds, unknown } = resolveUnitCodes(text, data.units);
    if (unknown.length) toast.error(`Not a unit of this cycle: ${unknown.join(", ")}`);
    if (!unitIds.length) return false;
    const next = [...new Set([...(folderByDir.get(dir)?.unitIds ?? []), ...unitIds])];
    if (next.length > MAX_UNITS) toast.error(`A folder can go to ${MAX_UNITS} units at most.`);
    setUnits(dir, next.slice(0, MAX_UNITS));
    return !unknown.length;
  }

  /** A picked folder → the unit is added to its units. */
  function giveFolder(unitId: string, text: string): boolean {
    const g = folderByDir.get(text === TOP ? "" : text);
    if (!g) {
      toast.error(`No folder "${text}": pick one from the list.`);
      return false;
    }
    if (g.unitIds.includes(unitId)) return true;
    if (g.unitIds.length >= MAX_UNITS) {
      toast.error(`A folder can go to ${MAX_UNITS} units at most.`);
      return false;
    }
    setUnits(g.dir, [...g.unitIds, unitId]);
    toast.success(`${unitById.get(unitId)?.unit_code} gets the photos of ${g.dir || TOP}.`);
    return true;
  }

  /** Take a unit off a folder (the last one off: the folder goes to no unit). */
  function removeUnit(dir: string, unitId: string) {
    const g = folderByDir.get(dir);
    if (g)
      setUnits(
        dir,
        g.unitIds.filter((id) => id !== unitId),
      );
  }

  function undo(dir: string) {
    setManual((m) => {
      const next = { ...m };
      delete next[dir];
      return next;
    });
  }

  function tick(paths: string[], on: boolean) {
    setUnticked((prev) => {
      const next = new Set(prev);
      for (const p of paths) {
        if (on) next.delete(p);
        else next.add(p);
      }
      return next;
    });
  }

  const ticks = {
    busy: running,
    isTicked,
    isUploaded,
    onToggle: (path: string) => tick([path], unticked.has(path)),
    onTick: tick,
  };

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
      rerender((n) => n + 1);
      router.refresh();
    } finally {
      setRunning(false);
    }
  }

  // —— the board's rows ——
  const inProject = (unitIds: string[], dir: string) =>
    !project ||
    unitIds.some((id) => unitById.get(id)?.project === project) ||
    (!unitIds.length && found(dir, project));

  const unitRows = (
    view === "none"
      ? lists.noPhotos.map((u) => unitById.get(u.id)!)
      : view === "ready"
        ? readyUnits
        : view === "units"
          ? data.units
          : []
  ).filter(
    (u) =>
      (!project || u.project === project) &&
      (!query ||
        found(u.unit_code, query) ||
        found(u.project, query) ||
        (unitFolders.get(u.id) ?? []).some((d) => found(d, query))),
  );
  const folderRows = (view === "folders" ? folders : view === "unmatched" ? unmatchedFolders : [])
    .filter((g) => inProject(g.unitIds, g.dir))
    .filter(
      (g) =>
        !query ||
        found(g.dir, query) ||
        g.unitIds.some((id) => found(unitById.get(id)?.unit_code ?? "", query)),
    );
  const VIEWS: { id: View; label: string; count: number; testId?: string }[] = [
    { id: "units", label: "All units", count: data.units.length },
    {
      id: "none",
      label: "In the Excel, no photos",
      count: lists.noPhotos.length,
      testId: "no-photos-title",
    },
    { id: "ready", label: "Photos to upload", count: readyUnits.length },
    { id: "folders", label: "All folders", count: folders.length },
    {
      id: "unmatched",
      label: "In the photos, not in the Excel",
      count: lists.notInExcel.length,
      testId: "not-in-excel-title",
    },
  ];
  const isUnitView = view === "units" || view === "none" || view === "ready";
  const rows = isUnitView ? unitRows.length : folderRows.length;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>The photographer&apos;s folder</CardTitle>
          <CardDescription>
            Connect the quarter&apos;s photo folder once: the tool remembers it. Each sub-folder (or
            photo) named like a unit goes to that unit; NB-064A-B goes to NB-064A and NB-064B; a
            project folder above makes that project&apos;s units win. Nothing is uploaded until you
            press Upload. Use Edge or Chrome on a laptop.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center gap-3">
          {source.kind === "permission" ? (
            <Button
              onClick={async () => {
                if (await requestFolderPermission(source.handle)) await read(source.handle);
                else toast.error("Without permission the tool cannot read that folder.");
              }}
            >
              <FolderOpen /> Open “{source.handle.name}” again
            </Button>
          ) : null}
          {supported ? (
            <Button
              variant={
                source.kind === "ready" || source.kind === "permission" ? "outline" : "default"
              }
              onClick={() => void connect()}
              disabled={running || source.kind === "reading"}
            >
              <FolderOpen /> {source.kind === "ready" ? "Change folder" : "Connect folder"}
            </Button>
          ) : null}
          {source.kind === "ready" && source.handle ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void read(source.handle!)}
              disabled={running}
              title="Read the folder again (new photos added since)"
            >
              <RefreshCw /> Read again
            </Button>
          ) : null}
          <button
            type="button"
            className={cn("text-sm underline", supported ? "text-muted-foreground" : "font-medium")}
            onClick={() => input.current?.click()}
            disabled={running}
          >
            {supported ? "or choose a folder just this once" : "Choose folder"}
          </button>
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
          {source.kind === "reading" ? (
            <p className="text-sm text-muted-foreground">
              Reading “{source.name}”… {source.count ? `${source.count} photos` : ""}
            </p>
          ) : null}
          {source.kind === "ready" ? (
            <p className="text-sm text-muted-foreground" data-testid="intake-summary">
              “{source.name}”: {files.length} photos in {folders.length} folder
              {folders.length === 1 ? "" : "s"}; {matched.length} match a unit
              {alreadyThere ? ` (${alreadyThere} already uploaded)` : ""}.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {source.kind === "ready" ? (
        <Card>
          <CardHeader className="space-y-3">
            <div className="flex flex-wrap gap-1" role="tablist" aria-label="Show">
              {VIEWS.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  role="tab"
                  aria-selected={view === v.id}
                  data-testid={v.testId}
                  onClick={() => {
                    setView(v.id);
                    setShown(PAGE);
                  }}
                  className={cn(
                    "rounded-md border px-3 py-1.5 text-sm",
                    view === v.id
                      ? "border-primary bg-primary text-primary-foreground"
                      : "hover:bg-muted",
                  )}
                >
                  {v.label} ({v.count})
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                aria-label="Find"
                placeholder={isUnitView ? "Find unit, project or folder…" : "Find folder or unit…"}
                className="h-8 w-60 rounded-md border bg-background px-2 text-sm"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShown(PAGE);
                }}
              />
              <select
                aria-label="Project"
                className="h-8 rounded-md border bg-background px-2 text-sm"
                value={project}
                onChange={(e) => {
                  setProject(e.target.value);
                  setShown(PAGE);
                }}
              >
                <option value="">All projects</option>
                {projects.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <span className="text-xs text-muted-foreground">{rows} shown</span>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto"
                onClick={() =>
                  saveFile(
                    new Blob([checkListsCsv(lists)], { type: "text/csv;charset=utf-8" }),
                    "Units check.csv",
                  )
                }
              >
                <Download /> Download the lists
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {isUnitView ? (
              <ul className="space-y-2" data-testid={view === "none" ? "no-photos" : "units-board"}>
                {unitRows.slice(0, shown).map((u) => (
                  <UnitCard
                    key={u.id}
                    unit={u}
                    photos={unitPhotos.get(u.id) ?? []}
                    folderDirs={unitFolders.get(u.id) ?? []}
                    status={statusOf(u.id)}
                    ticks={ticks}
                    onRemoveFolder={(dir) => removeUnit(dir, u.id)}
                    onGiveFolder={(text) => giveFolder(u.id, text)}
                  />
                ))}
                {!unitRows.length ? (
                  <li className="text-sm text-muted-foreground">
                    {view === "none" && !lists.noPhotos.length
                      ? "Every unit in the Excel has photos."
                      : "No unit to show."}
                  </li>
                ) : null}
              </ul>
            ) : (
              <ul
                className="space-y-2"
                data-testid={view === "unmatched" ? "not-in-excel" : "folders"}
              >
                {folderRows.slice(0, shown).map((g) => (
                  <FolderCard
                    key={g.dir}
                    folder={g}
                    unitCode={(id) => unitById.get(id)?.unit_code ?? "?"}
                    manual={manual[g.dir] !== undefined}
                    ticks={ticks}
                    onRemoveUnit={(id) => removeUnit(g.dir, id)}
                    onAddUnits={(text) => addUnits(g.dir, text)}
                    onUndo={() => undo(g.dir)}
                  />
                ))}
                {!folderRows.length ? (
                  <li className="text-sm text-muted-foreground">
                    {view === "unmatched" && !lists.notInExcel.length
                      ? "Every photo folder matched a unit."
                      : "No folder to show."}
                  </li>
                ) : null}
              </ul>
            )}
            {rows > shown ? (
              <Button variant="outline" className="mt-3" onClick={() => setShown((n) => n + PAGE)}>
                Show {Math.min(PAGE, rows - shown)} more
              </Button>
            ) : null}
            <datalist id="intake-units">
              {[...lists.noPhotos, ...data.units.filter((u) => !noPhotos.has(u.id))].map((u) => (
                <option key={u.id} value={u.unit_code}>
                  {u.project}
                  {noPhotos.has(u.id) ? " · no photos" : ""}
                </option>
              ))}
            </datalist>
            <datalist id="intake-folders">
              {[...unmatchedFolders, ...folders.filter((g) => !unmatchedFolders.includes(g))].map(
                (g) => (
                  <option key={g.dir} value={g.dir || TOP}>
                    {g.files.length} photo{g.files.length === 1 ? "" : "s"}
                    {g.unitIds.length
                      ? ` · ${g.unitIds.map((id) => unitById.get(id)?.unit_code).join(", ")}`
                      : " · no unit yet"}
                  </option>
                ),
              )}
            </datalist>
          </CardContent>
        </Card>
      ) : null}

      {source.kind === "ready" ? (
        <div className="sticky bottom-0 z-20 rounded-lg border bg-background/95 p-3 shadow-lg backdrop-blur">
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => upload()} disabled={running || !queue.length}>
              <Upload /> {running ? "Uploading…" : `Upload ${queue.length} photos`}
            </Button>
            {failed.length && !running ? (
              <Button variant="outline" onClick={() => upload(failed)}>
                Try the {failed.length} failed again
              </Button>
            ) : null}
            <span className="text-sm text-muted-foreground">
              {queue.length - toUpload
                ? `${queue.length - toUpload} already uploaded are skipped. `
                : ""}
              {matched.length - queue.length ? `${matched.length - queue.length} unticked. ` : ""}
              Photos are kept up to {data.settings.maxEdge} px
              {data.settings.keepOriginals ? " (originals kept)" : ""}.
            </span>
            {states.length ? (
              <div className="w-full space-y-1" data-testid="upload-progress">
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
                  <ul className="max-h-24 overflow-auto text-sm text-destructive">
                    {failed.slice(0, 20).map((i) => (
                      <li key={i}>
                        {queue[i]?.sourcePath}: {errors[i] ?? "failed"}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
