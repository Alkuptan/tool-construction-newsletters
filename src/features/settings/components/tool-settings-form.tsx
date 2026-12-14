"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateToolSettings } from "../actions";
import { toolSettingsSchema } from "../schema";
import type { ToolSettings } from "../queries";

export function ToolSettingsForm({ initial }: { initial: ToolSettings }) {
  const [maxEdge, setMaxEdge] = useState(String(initial.photoMaxEdge));
  const [quality, setQuality] = useState(String(initial.photoQuality));
  const [keepOriginals, setKeepOriginals] = useState(initial.photoKeepOriginals);
  const [cc, setCc] = useState(initial.ccEmails.join("\n"));
  const [subject, setSubject] = useState(initial.emailSubject);
  const [body, setBody] = useState(initial.emailBody);
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = {
      photoMaxEdge: maxEdge,
      photoQuality: quality,
      photoKeepOriginals: keepOriginals,
      ccEmails: cc,
      emailSubject: subject,
      emailBody: body,
    };
    const parsed = toolSettingsSchema.safeParse(values);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    startTransition(async () => {
      const result = await updateToolSettings(values);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Settings saved.");
    });
  }

  return (
    <form onSubmit={submit} className="flex max-w-lg flex-col gap-4">
      <div className="flex items-center gap-2">
        <Checkbox
          id="keep-originals"
          checked={keepOriginals}
          onCheckedChange={(v) => setKeepOriginals(v === true)}
        />
        <Label htmlFor="keep-originals">
          Keep photos exactly as the photographer delivered them
        </Label>
      </div>
      {!keepOriginals ? (
        <div className="flex flex-wrap gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="max-edge">Longest side kept (pixels)</Label>
            <Input
              id="max-edge"
              value={maxEdge}
              onChange={(e) => setMaxEdge(e.target.value)}
              className="w-32"
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="quality">JPEG quality (0.5–1)</Label>
            <Input
              id="quality"
              value={quality}
              onChange={(e) => setQuality(e.target.value)}
              className="w-32"
            />
          </div>
        </div>
      ) : null}
      <div className="flex flex-col gap-2">
        <Label htmlFor="cc">CC on every Outlook draft (one address per line)</Label>
        <Textarea id="cc" rows={3} value={cc} onChange={(e) => setCc(e.target.value)} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email-subject">Email subject</Label>
        <Input id="email-subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email-body">Email wording</Label>
        <Textarea id="email-body" rows={8} value={body} onChange={(e) => setBody(e.target.value)} />
        <p className="text-xs text-muted-foreground">
          {"{Name}"} = the clients&apos; titles and first names, {"{Unit}"}, {"{Project}"},{" "}
          {"{Period}"}; {"{newsletter}"} = where the newsletter picture goes. The PDF is always
          attached.
        </p>
      </div>
      <div>
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : "Save settings"}
        </Button>
      </div>
    </form>
  );
}
