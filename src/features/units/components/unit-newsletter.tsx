"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, Wand2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadNewsletters } from "./downloads";
import { generateNewsletters } from "./generator";

export function UnitNewsletterButtons({
  unitId,
  canGenerate,
  hasNewsletter,
  generateLabel,
}: {
  unitId: string;
  canGenerate: boolean;
  hasNewsletter: boolean;
  generateLabel: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function generate() {
    setBusy(true);
    try {
      const res = await generateNewsletters([unitId], () => {});
      const problem = res.failed[0] ?? res.skipped[0];
      if (problem) toast.error(`Not generated: ${problem.reason}.`);
      else toast.success("Newsletter generated.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generating failed.");
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    setBusy(true);
    try {
      await downloadNewsletters([unitId], "Newsletter.zip");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The download failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canGenerate ? (
        <Button onClick={generate} disabled={busy} data-testid="generate-one">
          <Wand2 /> {busy ? "Working…" : generateLabel}
        </Button>
      ) : null}
      {hasNewsletter ? (
        <Button variant="outline" onClick={download} disabled={busy} data-testid="download-one">
          <Download /> Download PPTX
        </Button>
      ) : null}
    </div>
  );
}
