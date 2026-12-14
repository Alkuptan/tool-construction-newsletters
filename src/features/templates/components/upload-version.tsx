"use client";

// Drag a .pptx in → the browser checks it (src/lib/merge) → upload straight
// to the private bucket → record it as the next version. The file is stored
// exactly as uploaded; a template with problems is still saved (the problems
// are shown to the designer).
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";
import { formatBytes } from "@/lib/format";
import type { TemplateReport } from "@/lib/merge/template-reader";
import { addTemplateVersion } from "../actions";
import { TEMPLATE_MAX_BYTES, TEMPLATE_MIME } from "../schema";
import { ReportView } from "./report-view";

type Checked = { file: File; report: TemplateReport };

export function UploadVersion({
  templateId,
  nextVersion,
  excelHeaders,
}: {
  templateId: string;
  nextVersion: number;
  excelHeaders: string[];
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [checking, setChecking] = useState(false);
  const [checked, setChecked] = useState<Checked | null>(null);
  const [makeActive, setMakeActive] = useState(true);
  const [isPending, startTransition] = useTransition();

  async function check(file: File) {
    if (!/\.pptx$/i.test(file.name)) {
      toast.error("Only PowerPoint files (.pptx) can be templates.");
      return;
    }
    if (file.size > TEMPLATE_MAX_BYTES) {
      toast.error("The file is larger than 50 MB.");
      return;
    }
    setChecking(true);
    try {
      // loaded on demand: the check runs in the browser only
      const { readTemplate } = await import("@/lib/merge/template-reader");
      const report = readTemplate(new Uint8Array(await file.arrayBuffer()), excelHeaders);
      setChecked({ file, report });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The file could not be read.");
      setChecked(null);
    } finally {
      setChecking(false);
    }
  }

  function save() {
    if (!checked) return;
    startTransition(async () => {
      const path = `${templateId}/${crypto.randomUUID()}.pptx`;
      const supabase = createClient();
      const { error: upError } = await supabase.storage
        .from("templates")
        .upload(path, checked.file, { contentType: TEMPLATE_MIME, upsert: false });
      if (upError) {
        toast.error("The upload failed. Check your connection and try again.");
        return;
      }
      const result = await addTemplateVersion({
        templateId,
        storagePath: path,
        fileName: checked.file.name,
        fileSize: checked.file.size,
        report: checked.report,
        makeActive,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(
        `Saved as version ${result.data.versionNo}${result.data.active ? " — now in use" : ""}.`,
      );
      setChecked(null);
      router.refresh();
    });
  }

  return (
    <div className="space-y-4">
      <div
        role="button"
        tabIndex={0}
        onClick={() => input.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const file = e.dataTransfer.files[0];
          if (file) void check(file);
        }}
        className={`flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-dashed p-8 text-center text-sm transition-colors ${
          over ? "border-primary bg-primary/5" : "border-muted-foreground/30 hover:bg-muted/40"
        }`}
      >
        <Upload className="size-6 text-muted-foreground" />
        <p className="font-medium">
          {checking ? "Checking…" : "Drop the PowerPoint here, or click to choose it"}
        </p>
        <p className="text-muted-foreground">
          Write fields as {"{{Field Name}}"}; name photo frames Image 1, Image 2, … in the Selection
          Pane.
        </p>
        <input
          ref={input}
          type="file"
          accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
          className="hidden"
          data-testid="template-file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void check(file);
            e.target.value = "";
          }}
        />
      </div>

      {checked ? (
        <div className="space-y-4 rounded-lg border p-4">
          <p className="text-sm">
            <span className="font-medium">{checked.file.name}</span>{" "}
            <span className="text-muted-foreground">({formatBytes(checked.file.size)})</span>
          </p>
          <ReportView report={checked.report} />
          <div className="flex items-center gap-2">
            <Checkbox
              id="make-active"
              checked={makeActive}
              onCheckedChange={(v) => setMakeActive(v === true)}
            />
            <Label htmlFor="make-active">Use this version for newsletters from now on</Label>
          </div>
          <div className="flex gap-2">
            <Button onClick={save} disabled={isPending}>
              {isPending ? "Saving…" : `Save as version ${nextVersion}`}
            </Button>
            <Button variant="ghost" onClick={() => setChecked(null)} disabled={isPending}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
