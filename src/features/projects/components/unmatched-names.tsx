"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { addProjectAlias } from "../actions";

/** One Excel project name that matched no project, with "add it to project …". */
export function UnmatchedName({
  name,
  units,
  projects,
}: {
  name: string;
  units: number;
  projects: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [projectId, setProjectId] = useState("");
  const [isPending, startTransition] = useTransition();
  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      <span className="min-w-40 font-medium">{name}</span>
      <span className="text-muted-foreground">
        {units} unit{units === 1 ? "" : "s"}
      </span>
      <Select value={projectId} onValueChange={setProjectId}>
        <SelectTrigger className="w-56" aria-label={`Project for ${name}`}>
          <SelectValue placeholder="Choose the project…" />
        </SelectTrigger>
        <SelectContent>
          {projects.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        size="sm"
        disabled={!projectId || isPending || name === "(no project)"}
        onClick={() =>
          startTransition(async () => {
            const result = await addProjectAlias({ projectId, alias: name });
            if (!result.ok) {
              toast.error(result.error);
              return;
            }
            toast.success(`“${name}” added. ${result.data.linked} unit(s) now match.`);
            router.refresh();
          })
        }
      >
        Add as other name
      </Button>
    </li>
  );
}
