"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

/**
 * Text box with a list to pick from (a datalist: typing narrows it). Picking
 * from the list adds at once; typed text is added with Enter or Add.
 */
export function PickInput({
  label,
  list,
  placeholder,
  disabled,
  onPick,
}: {
  label: string;
  list: string;
  placeholder: string;
  disabled?: boolean;
  /** true when it was used (the box is then emptied) */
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
        disabled={disabled}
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
        disabled={disabled || !text.trim()}
        onClick={() => submit(text)}
      >
        Add
      </Button>
    </span>
  );
}
