"use client";

import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** A one-time sign-in link to copy and send to the person (DECISIONS 0034). */
export function SignInLink({ name, link }: { name: string; link: string }) {
  return (
    <div className="space-y-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm dark:border-amber-800 dark:bg-amber-950">
      <p>
        Send this link to <strong>{name}</strong> (Teams or email). It opens “set your password”,
        works once and expires after about an hour.
      </p>
      <div className="flex gap-2">
        <Input
          readOnly
          value={link}
          className="font-mono text-xs"
          onFocus={(e) => e.target.select()}
        />
        <Button
          size="sm"
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(link);
            toast.success("Link copied.");
          }}
        >
          Copy
        </Button>
      </div>
    </div>
  );
}
