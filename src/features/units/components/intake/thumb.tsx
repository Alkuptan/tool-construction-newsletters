"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ImageOff } from "lucide-react";
import { thumbnail } from "@/lib/photos/thumbs";
import { cn } from "@/lib/utils";

/**
 * One photo still on the laptop, drawn only when it scrolls into view. The
 * tile is the switch: ticked photos are uploaded, unticked ones are not.
 */
export function Thumb({
  file,
  name,
  ticked,
  uploaded,
  frame,
  disabled,
  onToggle,
}: {
  file: File;
  name: string;
  ticked: boolean;
  /** already uploaded to this cycle: shown, not uploaded again */
  uploaded: boolean;
  /** the Image frame it would fill */
  frame: number | null;
  disabled: boolean;
  onToggle: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        seen.disconnect();
        thumbnail(file).then(
          (u) => !cancelled && setUrl(u),
          () => !cancelled && setFailed(true),
        );
      },
      { rootMargin: "300px" },
    );
    seen.observe(el);
    return () => {
      cancelled = true;
      seen.disconnect();
    };
  }, [file]);

  const on = ticked && !uploaded;
  return (
    <button
      ref={ref}
      type="button"
      disabled={disabled || uploaded}
      aria-pressed={on}
      aria-label={uploaded ? `${name} (already uploaded)` : `Use ${name}`}
      title={name}
      onClick={onToggle}
      data-testid="thumb"
      className={cn(
        "relative block w-24 shrink-0 overflow-hidden rounded border text-left",
        on ? "border-primary ring-2 ring-primary/40" : "hover:border-primary/40",
        !ticked && !uploaded && "opacity-50",
      )}
    >
      <span className="flex aspect-[4/3] w-full items-center justify-center bg-muted">
        {url ? (
          // a local picture of a file on the laptop, not a served image
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={name} className="h-full w-full object-cover" />
        ) : failed ? (
          <ImageOff className="size-4 text-muted-foreground" />
        ) : null}
      </span>
      {uploaded ? (
        <span className="absolute top-1 left-1 rounded bg-emerald-600 px-1 text-[10px] leading-4 font-medium text-white">
          Uploaded
        </span>
      ) : (
        <span
          className={cn(
            "absolute top-1 left-1 flex size-4 items-center justify-center rounded-[4px] border",
            ticked
              ? "border-primary bg-primary text-primary-foreground"
              : "border-input bg-background/80",
          )}
        >
          {ticked ? <Check className="size-3" /> : null}
        </span>
      )}
      {on && frame !== null ? (
        <span className="absolute top-1 right-1 rounded bg-primary px-1 text-[10px] leading-4 font-medium text-primary-foreground">
          Image {frame}
        </span>
      ) : null}
      <span className="block truncate px-1 py-0.5 text-[10px] text-muted-foreground">{name}</span>
    </button>
  );
}
