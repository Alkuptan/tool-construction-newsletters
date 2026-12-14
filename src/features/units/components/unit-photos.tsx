"use client";

// The unit page's photos: which photo fills Image 1, Image 2, … (clicking a
// frame that another photo holds swaps them), take a photo off the unit, or
// add photos for this unit only, or also use a photo for other units.
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ImagePlus, Link2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDay } from "@/lib/format";
import { linkPhotoToUnits, removePhotoFromUnit, setPhotoSlot } from "../actions";
import { PHOTO_TYPES, uploadPhotos, type UploadSettings } from "./uploader";

export type PhotoView = {
  id: string;
  url: string | null;
  fileName: string;
  sourcePath: string;
  takenAt: string | null;
  slot: number | null;
  sharedWith: string[];
};

export function UnitPhotos({
  unitId,
  unitCode,
  cycleId,
  photos,
  frames,
  canWork,
  uploadSettings,
  unitCodes = [],
}: {
  unitId: string;
  unitCode: string;
  cycleId: string;
  photos: PhotoView[];
  /** the template's frame numbers, e.g. [1, 2] */
  frames: number[];
  canWork: boolean;
  uploadSettings: UploadSettings | null;
  /** the open cycle's other unit codes, offered while typing */
  unitCodes?: string[];
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();
  const [uploading, setUploading] = useState<string | null>(null);
  const [linking, setLinking] = useState<string | null>(null);
  const [codes, setCodes] = useState("");

  function link(photo: PhotoView) {
    startTransition(async () => {
      const res = await linkPhotoToUnits({ photoId: photo.id, codes });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      const { linked, unknown } = res.data;
      if (linked.length) toast.success(`${photo.fileName} is now also on ${linked.join(", ")}.`);
      if (unknown.length) toast.error(`No unit in this cycle called ${unknown.join(", ")}.`);
      if (!unknown.length) {
        setLinking(null);
        setCodes("");
      }
      router.refresh();
    });
  }

  function setSlot(photoId: string, slot: number | null) {
    startTransition(async () => {
      const res = await setPhotoSlot({ unitId, photoId, slot });
      if (!res.ok) toast.error(res.error);
      router.refresh();
    });
  }

  function remove(photo: PhotoView) {
    const also = photo.sharedWith.length ? ` It stays on ${photo.sharedWith.join(", ")}.` : "";
    if (!window.confirm(`Take ${photo.fileName} off ${unitCode}?${also}`)) return;
    startTransition(async () => {
      const res = await removePhotoFromUnit({ unitId, photoId: photo.id });
      if (!res.ok) toast.error(res.error);
      router.refresh();
    });
  }

  async function add(list: FileList | null) {
    if (!list || !uploadSettings) return;
    const files = [...list].filter((f) => PHOTO_TYPES.test(f.name));
    if (!files.length) return;
    setUploading(`Uploading 0 of ${files.length}…`);
    let n = 0;
    const counts = await uploadPhotos(
      files.map((file) => ({ file, sourcePath: `${unitCode}/${file.name}`, unitIds: [unitId] })),
      cycleId,
      uploadSettings,
      new Set(),
      (_i, state) => {
        if (state === "done" || state === "failed")
          setUploading(`Uploading ${++n} of ${files.length}…`);
      },
    );
    setUploading(null);
    if (counts.failed) toast.error(`${counts.failed} photo(s) did not upload.`);
    router.refresh();
  }

  const missing = frames.filter((n) => !photos.some((p) => p.slot === n));

  return (
    <div className="space-y-4">
      {missing.length ? (
        <p className="text-sm text-amber-700 dark:text-amber-300" data-testid="missing-frames">
          No photo yet for {missing.map((n) => `Image ${n}`).join(", ")}.
        </p>
      ) : null}
      <div
        className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4"
        data-testid="unit-photos"
      >
        {photos.map((p) => (
          <figure key={p.id} className="space-y-2 rounded-lg border p-2" data-testid="photo">
            <div className="relative aspect-[4/3] overflow-hidden rounded bg-muted">
              {p.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- private signed link
                <img
                  src={p.url}
                  alt={p.fileName}
                  loading="lazy"
                  className="size-full object-cover"
                />
              ) : null}
              {p.slot ? (
                <span className="absolute top-1 left-1 rounded bg-primary px-1.5 py-0.5 text-xs text-primary-foreground">
                  Image {p.slot}
                </span>
              ) : null}
              {canWork ? (
                <button
                  type="button"
                  onClick={() => remove(p)}
                  disabled={isPending}
                  className="absolute top-1 right-1 rounded bg-background/80 p-1 hover:bg-background"
                  aria-label={`Take ${p.fileName} off this unit`}
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>
            <figcaption className="space-y-1 text-xs">
              <p className="truncate font-medium" title={p.sourcePath}>
                {p.fileName}
              </p>
              <p className="text-muted-foreground">
                {p.takenAt ? formatDay(p.takenAt) : ""}
                {p.sharedWith.length ? ` · also ${p.sharedWith.join(", ")}` : ""}
              </p>
              {canWork ? (
                <div className="flex flex-wrap gap-1">
                  {frames.map((n) => (
                    <Button
                      key={n}
                      size="xs"
                      variant={p.slot === n ? "default" : "outline"}
                      disabled={isPending}
                      onClick={() => setSlot(p.id, p.slot === n ? null : n)}
                      aria-pressed={p.slot === n}
                    >
                      Image {n}
                    </Button>
                  ))}
                  <Button
                    size="xs"
                    variant="ghost"
                    disabled={isPending}
                    onClick={() => {
                      setLinking(linking === p.id ? null : p.id);
                      setCodes("");
                    }}
                    aria-expanded={linking === p.id}
                  >
                    <Link2 /> Also use for…
                  </Button>
                </div>
              ) : null}
              {canWork && linking === p.id ? (
                <form
                  className="flex gap-1 pt-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    link(p);
                  }}
                >
                  <Input
                    autoFocus
                    aria-label={`Other units for ${p.fileName}`}
                    placeholder="Unit codes, e.g. NB-064A, GV-63"
                    value={codes}
                    onChange={(e) => setCodes(e.target.value)}
                    list="unit-codes"
                    className="h-7 text-xs"
                  />
                  <Button size="xs" type="submit" disabled={isPending || !codes.trim()}>
                    Add
                  </Button>
                </form>
              ) : null}
            </figcaption>
          </figure>
        ))}
        {!photos.length ? (
          <p className="col-span-full text-sm text-muted-foreground">No photos yet.</p>
        ) : null}
      </div>
      {canWork ? (
        <datalist id="unit-codes">
          {unitCodes
            .filter((c) => c !== unitCode)
            .map((c) => (
              <option key={c} value={c} />
            ))}
        </datalist>
      ) : null}
      {canWork && uploadSettings ? (
        <div className="flex items-center gap-3">
          <Button variant="outline" onClick={() => input.current?.click()} disabled={!!uploading}>
            <ImagePlus /> Add photos
          </Button>
          {uploading ? <span className="text-sm text-muted-foreground">{uploading}</span> : null}
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="hidden"
            data-testid="unit-photo-files"
            onChange={(e) => {
              void add(e.target.files);
              e.target.value = "";
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
