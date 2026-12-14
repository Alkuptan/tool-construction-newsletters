"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Pencil, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createProject, updateProject } from "../actions";
import { projectSchema } from "../schema";

type Editable = {
  id: string;
  name: string;
  unitPattern: string | null;
  templateId: string | null;
  aliases: string[];
};

const DEFAULT = "default";

/** New project (no `project`) or edit one. */
export function ProjectDialog({
  project,
  templates,
}: {
  project?: Editable;
  templates: { id: string; name: string; isDefault: boolean }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(project?.name ?? "");
  const [aliases, setAliases] = useState((project?.aliases ?? []).join("\n"));
  const [pattern, setPattern] = useState(project?.unitPattern ?? "");
  const [templateId, setTemplateId] = useState(project?.templateId ?? DEFAULT);
  const [isPending, startTransition] = useTransition();

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = {
      name,
      unitPattern: pattern,
      templateId: templateId === DEFAULT ? "" : templateId,
      aliases: aliases.split(/\n|,/),
    };
    const parsed = projectSchema.safeParse(values);
    if (!parsed.success) {
      toast.error(parsed.error.issues[0]?.message ?? "Check the form.");
      return;
    }
    startTransition(async () => {
      const result = project
        ? await updateProject({ ...values, id: project.id })
        : await createProject(values);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const linked = "linked" in result.data ? result.data.linked : 0;
      toast.success(
        `${parsed.data.name} saved.${linked ? ` ${linked} unit${linked === 1 ? "" : "s"} of this cycle now match it.` : ""}`,
      );
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {project ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${project.name}`}>
            <Pencil />
          </Button>
        ) : (
          <Button>
            <Plus />
            New project
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{project ? `Edit ${project.name}` : "New project"}</DialogTitle>
          <DialogDescription>
            Other names are every way the Excel or the photo folders write this project.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="project-name">Name</Label>
            <Input
              id="project-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="project-aliases">Other names (one per line)</Label>
            <Textarea
              id="project-aliases"
              rows={4}
              value={aliases}
              onChange={(e) => setAliases(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="project-pattern">Unit-code pattern (optional)</Label>
            <Input
              id="project-pattern"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              placeholder="e.g. ^K6-"
              className="font-mono"
            />
            <p className="text-xs text-muted-foreground">
              Units whose code matches go to this project, e.g. ^K6- sends K6-101 here.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="project-template">Template</Label>
            <Select value={templateId} onValueChange={setTemplateId}>
              <SelectTrigger id="project-template" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={DEFAULT}>Default template</SelectItem>
                {templates
                  .filter((t) => !t.isDefault)
                  .map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter showCloseButton>
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
