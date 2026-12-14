"use client";

// Units (screen 3): this cycle's units with filters; select many → Generate
// or Download PPTX (ZIP). Generating runs in this browser.
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, Mail, Send, Wand2 } from "lucide-react";
import Link from "@/components/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { naturalCompare } from "@/lib/merge/zip";
import type { Stage } from "../board";
import { downloadNewsletters } from "./downloads";
import { generateNewsletters, type GenerateProgress } from "./generator";
import { makeDrafts } from "./journey";
import { markSent } from "../actions";

export type UnitListRow = {
  id: string;
  unitCode: string;
  projectName: string;
  stage: Stage;
  stageLabel: string;
  outOfDate: boolean;
  photos: number;
  framesFilled: number;
  framesNeeded: number;
  problems: string[];
  hasNewsletter: boolean;
};

const STAGE_STYLE: Record<Stage, string> = {
  not_this_quarter: "bg-muted text-muted-foreground",
  no_template: "bg-destructive/10 text-destructive",
  waiting: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  ready: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  generated: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  converted: "bg-teal-100 text-teal-900 dark:bg-teal-950 dark:text-teal-200",
  approved: "bg-indigo-100 text-indigo-900 dark:bg-indigo-950 dark:text-indigo-200",
  draft_made: "bg-violet-100 text-violet-900 dark:bg-violet-950 dark:text-violet-200",
  sent: "bg-primary text-primary-foreground",
};

export function StageBadge({
  stage,
  label,
  outOfDate,
}: {
  stage: Stage;
  label: string;
  outOfDate?: boolean;
}) {
  return (
    <span className="flex flex-wrap items-center gap-1">
      <Badge className={STAGE_STYLE[stage]} data-testid="stage">
        {label}
      </Badge>
      {outOfDate ? (
        <Badge variant="outline" className="text-amber-700 dark:text-amber-300">
          out of date
        </Badge>
      ) : null}
    </span>
  );
}

export function UnitsTable({
  rows,
  canWork,
  periodLabel,
}: {
  rows: UnitListRow[];
  canWork: boolean;
  periodLabel: string;
}) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [stage, setStage] = useState<string>("");
  const [project, setProject] = useState<string>("");
  const [onlyProblems, setOnlyProblems] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [progress, setProgress] = useState<GenerateProgress | null>(null);
  const [busy, setBusy] = useState(false);

  const projects = useMemo(
    () => [...new Set(rows.map((r) => r.projectName))].sort(naturalCompare),
    [rows],
  );
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!needle || r.unitCode.toLowerCase().includes(needle)) &&
        (!stage || r.stage === stage || (stage === "out_of_date" && r.outOfDate)) &&
        (!project || r.projectName === project) &&
        (!onlyProblems || r.problems.length > 0),
    );
  }, [rows, q, stage, project, onlyProblems]);
  const picked = shown.filter((r) => selected.has(r.id));
  const allPicked = shown.length > 0 && picked.length === shown.length;

  function toggle(id: string, on: boolean) {
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function generate() {
    const ids = picked
      .filter((r) => r.stage !== "not_this_quarter" && r.stage !== "sent")
      .map((r) => r.id);
    if (!ids.length) return;
    setBusy(true);
    try {
      const result = await generateNewsletters(ids, setProgress);
      const made = result.done - result.failed.length - result.skipped.length;
      if (result.failed.length)
        toast.error(`${result.failed.length} newsletter(s) failed. See below.`);
      else toast.success(`${made} newsletter(s) generated.`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Generating failed.");
    } finally {
      setBusy(false);
    }
  }

  async function drafts() {
    const ids = picked
      .filter((r) => r.stage === "approved" || r.stage === "draft_made")
      .map((r) => r.id);
    if (!ids.length) {
      toast.error("None of the selected units is approved.");
      return;
    }
    setBusy(true);
    try {
      const n = await makeDrafts(ids, `Outlook drafts ${periodLabel}.zip`);
      if (n) toast.success(`${n} Outlook draft(s) downloaded. Open each, check it and press Send.`);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Making the drafts failed.");
    } finally {
      setBusy(false);
    }
  }

  async function sent() {
    const ids = picked.filter((r) => r.stage === "draft_made").map((r) => r.id);
    if (!ids.length) {
      toast.error("None of the selected units has a draft made.");
      return;
    }
    if (!window.confirm(`Mark ${ids.length} newsletter(s) as sent today?`)) return;
    setBusy(true);
    try {
      const res = await markSent({ unitIds: ids });
      if (!res.ok) toast.error(res.error);
      else toast.success(`${res.data.moved} marked as sent.`);
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function download() {
    const ids = picked.filter((r) => r.hasNewsletter).map((r) => r.id);
    if (!ids.length) {
      toast.error("None of the selected units has a newsletter yet.");
      return;
    }
    setBusy(true);
    try {
      await downloadNewsletters(ids, `Newsletters ${periodLabel}.zip`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "The download failed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          placeholder="Search unit…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-44"
          aria-label="Search unit"
        />
        <select
          aria-label="Stage"
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={stage}
          onChange={(e) => setStage(e.target.value)}
        >
          <option value="">All stages</option>
          <option value="waiting">Waiting for photos</option>
          <option value="ready">Ready</option>
          <option value="generated">Generated</option>
          <option value="converted">Converted</option>
          <option value="approved">Approved</option>
          <option value="draft_made">Draft made</option>
          <option value="sent">Sent</option>
          <option value="out_of_date">Out of date</option>
          <option value="no_template">No template</option>
          <option value="not_this_quarter">Not this quarter</option>
        </select>
        <select
          aria-label="Project"
          className="h-9 rounded-md border bg-background px-2 text-sm"
          value={project}
          onChange={(e) => setProject(e.target.value)}
        >
          <option value="">All projects</option>
          {projects.map((p) => (
            <option key={p}>{p}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={onlyProblems} onCheckedChange={(v) => setOnlyProblems(v === true)} />
          Problems only
        </label>
        <span className="ml-auto flex gap-2">
          {canWork ? (
            <Button onClick={generate} disabled={busy || !picked.length} data-testid="generate">
              <Wand2 /> Generate{picked.length ? ` ${picked.length}` : ""}
            </Button>
          ) : null}
          <Button variant="outline" onClick={download} disabled={busy || !picked.length}>
            <Download /> Download PPTX
          </Button>
          {canWork ? (
            <>
              <Button
                variant="outline"
                onClick={drafts}
                disabled={busy || !picked.length}
                data-testid="make-drafts"
              >
                <Mail /> Make drafts
              </Button>
              <Button
                variant="outline"
                onClick={sent}
                disabled={busy || !picked.length}
                data-testid="mark-sent"
              >
                <Send /> Mark sent
              </Button>
            </>
          ) : null}
        </span>
      </div>

      {progress ? (
        <div className="space-y-1 rounded-lg border p-3 text-sm" data-testid="generate-progress">
          <div className="h-2 overflow-hidden rounded bg-muted">
            <div
              className="h-full bg-primary transition-all"
              style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }}
            />
          </div>
          <p>
            {progress.done} of {progress.total} done
            {progress.skipped.length ? `, ${progress.skipped.length} skipped` : ""}
            {progress.failed.length ? `, ${progress.failed.length} failed` : ""}.
          </p>
          {[...progress.skipped, ...progress.failed].length ? (
            <ul className="text-muted-foreground">
              {progress.skipped.map((s) => (
                <li key={`s${s.unitCode}`}>
                  {s.unitCode}: skipped — {s.reason}
                </li>
              ))}
              {progress.failed.map((s) => (
                <li key={`f${s.unitCode}`} className="text-destructive">
                  {s.unitCode}: {s.reason}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <Table data-testid="units">
        <TableHeader>
          <TableRow>
            <TableHead className="w-8">
              <Checkbox
                aria-label="Select all shown"
                checked={allPicked}
                onCheckedChange={(v) =>
                  setSelected(v === true ? new Set(shown.map((r) => r.id)) : new Set())
                }
              />
            </TableHead>
            <TableHead>Unit</TableHead>
            <TableHead>Project</TableHead>
            <TableHead className="text-right">Photos</TableHead>
            <TableHead>Frames</TableHead>
            <TableHead>Stage</TableHead>
            <TableHead>Problems</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((r) => (
            <TableRow key={r.id} data-state={selected.has(r.id) ? "selected" : undefined}>
              <TableCell>
                <Checkbox
                  aria-label={`Select ${r.unitCode}`}
                  checked={selected.has(r.id)}
                  onCheckedChange={(v) => toggle(r.id, v === true)}
                />
              </TableCell>
              <TableCell className="font-medium">
                <Link href={`/units/${r.id}`} className="underline-offset-2 hover:underline">
                  {r.unitCode}
                </Link>
              </TableCell>
              <TableCell>{r.projectName}</TableCell>
              <TableCell className="text-right">{r.photos || ""}</TableCell>
              <TableCell>{r.framesNeeded ? `${r.framesFilled}/${r.framesNeeded}` : ""}</TableCell>
              <TableCell>
                <StageBadge stage={r.stage} label={r.stageLabel} outOfDate={r.outOfDate} />
              </TableCell>
              <TableCell className="max-w-72 text-xs whitespace-normal text-muted-foreground">
                {r.problems.join(" ")}
              </TableCell>
            </TableRow>
          ))}
          {!shown.length ? (
            <TableRow>
              <TableCell colSpan={7} className="py-8 text-center text-muted-foreground">
                No units match.
              </TableCell>
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
      <p className="text-xs text-muted-foreground">
        {shown.length} of {rows.length} units shown.
      </p>
    </div>
  );
}
