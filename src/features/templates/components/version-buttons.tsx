"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { setActiveVersion, templateDownloadLink } from "../actions";

export function DownloadVersionButton({ versionId }: { versionId: string }) {
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const result = await templateDownloadLink({ versionId });
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          window.location.assign(result.data.url);
        })
      }
    >
      <Download />
      Download
    </Button>
  );
}

export function SetActiveButton({
  templateId,
  versionId,
}: {
  templateId: string;
  versionId: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  return (
    <Button
      size="sm"
      variant="secondary"
      disabled={isPending}
      onClick={() =>
        startTransition(async () => {
          const result = await setActiveVersion({ templateId, versionId });
          if (!result.ok) {
            toast.error(result.error);
            return;
          }
          toast.success("This version is now in use.");
          router.refresh();
        })
      }
    >
      {isPending ? "Saving…" : "Use this version"}
    </Button>
  );
}
