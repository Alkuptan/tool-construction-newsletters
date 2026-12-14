"use client";

// The unit page's newsletter steps after generating: approve (after looking
// at the JPEG), make the Outlook draft, mark it sent, and — admin only —
// re-open a sent one.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CheckCircle2, Mail, RotateCcw, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Stage } from "../board";
import { approveNewsletters, markSent, reopenNewsletter } from "../actions";
import { makeDrafts } from "./journey";

export function UnitJourney({
  unitId,
  unitCode,
  stage,
  canWork,
  canReopen,
  hasClientEmail,
}: {
  unitId: string;
  unitCode: string;
  stage: Stage;
  canWork: boolean;
  canReopen: boolean;
  hasClientEmail: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [sentOn, setSentOn] = useState(() => new Date().toISOString().slice(0, 10));

  async function run(work: () => Promise<{ ok: boolean; error?: string } | void>, done: string) {
    setBusy(true);
    try {
      const res = await work();
      if (res && !res.ok) toast.error(res.error ?? "That did not work.");
      else toast.success(done);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "That did not work.");
    } finally {
      setBusy(false);
    }
  }

  if (!canWork) return null;
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="journey">
      {stage === "converted" ? (
        <Button
          disabled={busy}
          onClick={() => run(() => approveNewsletters({ unitIds: [unitId] }), "Approved.")}
        >
          <CheckCircle2 /> Approve
        </Button>
      ) : null}
      {stage === "approved" || stage === "draft_made" ? (
        <Button
          variant={stage === "approved" ? "default" : "outline"}
          disabled={busy || !hasClientEmail}
          title={hasClientEmail ? undefined : "Add a client email first"}
          onClick={() =>
            run(async () => {
              const n = await makeDrafts([unitId], `Drafts ${unitCode}.zip`);
              if (!n) return { ok: false, error: "No draft was made." };
            }, "Outlook draft downloaded — open it, check it and press Send.")
          }
        >
          <Mail /> {stage === "draft_made" ? "Make the draft again" : "Make Outlook draft"}
        </Button>
      ) : null}
      {stage === "draft_made" ? (
        <span className="flex items-center gap-2">
          <Input
            type="date"
            value={sentOn}
            onChange={(e) => setSentOn(e.target.value)}
            className="w-40"
            aria-label="Sent on"
          />
          <Button
            disabled={busy || !sentOn}
            onClick={() => run(() => markSent({ unitIds: [unitId], sentOn }), "Marked as sent.")}
          >
            <Send /> Mark sent
          </Button>
        </span>
      ) : null}
      {stage === "sent" && canReopen ? (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() =>
            window.confirm(`Re-open ${unitCode}? It goes back to Approved.`) &&
            run(() => reopenNewsletter({ unitId }), "Re-opened.")
          }
        >
          <RotateCcw /> Re-open
        </Button>
      ) : null}
    </div>
  );
}
