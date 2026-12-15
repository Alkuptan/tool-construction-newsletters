"use client";

// The Photos board's cards: one per unit (its photos as thumbnails, the
// folders it gets them from) and one per folder (its photos, its units).
import { useState } from "react";
import Link from "next/link";
import { X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { framePlan, type UnitPhoto } from "@/lib/import/intake-board";
import type { FolderMatch } from "@/lib/import/photo-match";
import type { IntakeData } from "../../queries";
import { PickInput } from "./pick-input";
import { Thumb } from "./thumb";

export type Picked = { path: string; file: File };
export type IntakeUnit = IntakeData["units"][number];
export type UnitStatus = "none" | "new" | "has";

type Ticks = {
  busy: boolean;
  isTicked: (path: string) => boolean;
  isUploaded: (p: Picked) => boolean;
  onToggle: (path: string) => void;
  onTick: (paths: string[], on: boolean) => void;
};

/** Thumbnails shown before "Show all". */
const FIRST = 8;

export const TOP = "(top folder)";
const fileName = (path: string) => path.split("/").pop() ?? path;
const shortDir = (dir: string) => dir.split("/").filter(Boolean).slice(-2).join("/") || TOP;

const STATUS: Record<UnitStatus, { label: string; className: string }> = {
  none: { label: "No photos", className: "bg-amber-100 text-amber-900" },
  new: { label: "Photos to upload", className: "bg-sky-100 text-sky-900" },
  has: { label: "Has photos", className: "bg-emerald-100 text-emerald-900" },
};

function Thumbs({
  photos,
  frames,
  ticks,
  usable = () => true,
}: {
  photos: Picked[];
  frames: Map<string, number | null>;
  ticks: Ticks;
  /** false: the photo goes to no unit, so there is nothing to tick */
  usable?: (p: Picked) => boolean;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? photos : photos.slice(0, FIRST);
  return (
    <div className="flex flex-wrap items-end gap-1.5">
      {shown.map((p) => (
        <Thumb
          key={p.path}
          file={p.file}
          name={fileName(p.path)}
          ticked={usable(p) && ticks.isTicked(p.path)}
          uploaded={ticks.isUploaded(p)}
          frame={frames.get(p.path) ?? null}
          disabled={ticks.busy || !usable(p)}
          onToggle={() => ticks.onToggle(p.path)}
        />
      ))}
      {photos.length > FIRST ? (
        <Button variant="ghost" size="sm" onClick={() => setAll((v) => !v)}>
          {all ? "Show fewer" : `Show all ${photos.length}`}
        </Button>
      ) : null}
    </div>
  );
}

export function UnitCard({
  unit,
  photos,
  folderDirs,
  status,
  ticks,
  onRemoveFolder,
  onGiveFolder,
}: {
  unit: IntakeUnit;
  photos: UnitPhoto<Picked>[];
  folderDirs: string[];
  status: UnitStatus;
  ticks: Ticks;
  onRemoveFolder: (dir: string) => void;
  onGiveFolder: (text: string) => boolean;
}) {
  const fresh = photos.filter((p) => !ticks.isUploaded(p.file));
  const ticked = fresh.filter((p) => ticks.isTicked(p.file.path));
  const plan = framePlan(unit, ticked.length);
  const frames = new Map(ticked.map((p, i) => [p.file.path, plan[i] ?? null]));
  const byName = [...new Set(photos.filter((p) => !p.byFolder).map((p) => p.dir))];
  const s = STATUS[status];
  return (
    <li className="space-y-2 rounded-lg border p-3" data-testid="unit-card">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/units/${unit.id}`} className="font-medium hover:underline">
          {unit.unit_code}
        </Link>
        <span className="text-sm text-muted-foreground">{unit.project}</span>
        <span className={`rounded px-1.5 py-0.5 text-xs ${s.className}`} data-testid="unit-status">
          {s.label}
        </span>
        <span className="ml-auto text-xs text-muted-foreground">
          {fresh.length ? `${ticked.length} of ${fresh.length} new ticked` : null}
          {fresh.length && unit.photoCount ? " · " : null}
          {unit.photoCount ? `${unit.photoCount} already on the unit` : null}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {folderDirs.map((dir) => (
          <Badge key={dir} variant="secondary" className="gap-1 font-mono" title={dir}>
            {shortDir(dir)}
            <button
              type="button"
              aria-label={`Take ${dir || TOP} off ${unit.unit_code}`}
              className="hover:text-destructive"
              disabled={ticks.busy}
              onClick={() => onRemoveFolder(dir)}
            >
              <X className="size-3" />
            </button>
          </Badge>
        ))}
        {byName.map((dir) => (
          <span key={dir} className="text-xs text-muted-foreground" title={dir}>
            by photo name in {shortDir(dir)}
          </span>
        ))}
        <PickInput
          label={`Folder for ${unit.unit_code}`}
          list="intake-folders"
          placeholder={folderDirs.length ? "Add another folder…" : "Give a folder…"}
          disabled={ticks.busy}
          onPick={onGiveFolder}
        />
        {fresh.length > 1 ? (
          <span className="ml-auto flex gap-1">
            <Button
              variant="ghost"
              size="sm"
              disabled={ticks.busy}
              onClick={() =>
                ticks.onTick(
                  fresh.map((p) => p.file.path),
                  true,
                )
              }
            >
              Tick all
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={ticks.busy}
              onClick={() =>
                ticks.onTick(
                  fresh.map((p) => p.file.path),
                  false,
                )
              }
            >
              Untick all
            </Button>
          </span>
        ) : null}
      </div>
      {photos.length ? (
        <Thumbs photos={photos.map((p) => p.file)} frames={frames} ticks={ticks} />
      ) : (
        <p className="text-xs text-muted-foreground">No photo in the folder goes to this unit.</p>
      )}
    </li>
  );
}

export function FolderCard({
  folder,
  unitCode,
  manual,
  ticks,
  onRemoveUnit,
  onAddUnits,
  onUndo,
}: {
  folder: FolderMatch<Picked>;
  unitCode: (id: string) => string;
  /** units chosen by hand (undo goes back to the name's match) */
  manual: boolean;
  ticks: Ticks;
  onRemoveUnit: (id: string) => void;
  onAddUnits: (text: string) => boolean;
  onUndo: () => void;
}) {
  const g = folder;
  const where = g.dir || TOP;
  const loose = g.unitIds.length ? [] : g.looseFiles;
  const byName = g.unitIds.length ? 0 : g.files.length - g.looseFiles.length;
  return (
    <li className="space-y-2 rounded-lg border p-3" data-testid="folder-card">
      <div className="flex flex-wrap items-center gap-2">
        <span className="max-w-full truncate font-mono text-sm" title={g.dir}>
          {where}
        </span>
        <span className="text-xs text-muted-foreground">
          {g.files.length} photo{g.files.length === 1 ? "" : "s"}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-1">
        {g.unitIds.map((id) => (
          <Badge key={id} variant="secondary" className="gap-1" data-testid="folder-unit">
            {unitCode(id)}
            <button
              type="button"
              aria-label={`Remove ${unitCode(id)} from ${g.dir || "the top folder"}`}
              className="hover:text-destructive"
              disabled={ticks.busy}
              onClick={() => onRemoveUnit(id)}
            >
              <X className="size-3" />
            </button>
          </Badge>
        ))}
        {byName ? (
          <span className="text-xs text-muted-foreground">{byName} matched by photo name</span>
        ) : null}
        {g.unitIds.length < 26 ? (
          <PickInput
            label={`Unit for ${g.dir || "the top folder"}`}
            list="intake-units"
            placeholder={g.unitIds.length ? "Add another unit…" : "Give unit(s)…"}
            disabled={ticks.busy}
            onPick={onAddUnits}
          />
        ) : null}
        {manual ? (
          <button
            type="button"
            className="text-xs text-muted-foreground underline"
            disabled={ticks.busy}
            onClick={onUndo}
          >
            undo
          </button>
        ) : null}
      </div>
      {loose.length && loose.length < g.files.length ? (
        <p className="text-xs text-muted-foreground">
          Named like no unit: {loose.map((f) => fileName(f.path)).join(", ")}
        </p>
      ) : null}
      <Thumbs
        photos={g.files}
        frames={new Map()}
        ticks={ticks}
        usable={(p) => (g.byFile.get(p) ?? []).length > 0}
      />
    </li>
  );
}
