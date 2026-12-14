// The template check report: fields found, photo frames, problems. Plain
// markup (no hooks), so both the pages and the upload box can show it.
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { TemplateReport } from "@/lib/merge/template-reader";

export function ReportView({ report }: { report: TemplateReport }) {
  const frames = [...new Set(report.frames.map((f) => f.n))];
  return (
    <div className="space-y-3 text-sm" data-testid="template-report">
      {report.problems.length === 0 ? (
        <p className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="size-4" /> No problems found.
        </p>
      ) : (
        <ul className="space-y-1">
          {report.problems.map((p) => (
            <li key={p} className="flex gap-2 text-amber-700 dark:text-amber-400">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>{p}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-muted-foreground">
          {report.slides} slide{report.slides === 1 ? "" : "s"} · Photo frames:
        </span>
        {frames.length ? (
          frames.map((n) => (
            <Badge key={n} variant="secondary">
              Image {n}
            </Badge>
          ))
        ) : (
          <span>none</span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-muted-foreground">Fields:</span>
        {report.fields.length ? (
          report.fields.map((f) => (
            <Badge
              key={f}
              variant={report.unknownFields.includes(f) ? "destructive" : "outline"}
              className="font-mono"
            >
              {`{{${f}}}`}
            </Badge>
          ))
        ) : (
          <span>none</span>
        )}
      </div>
    </div>
  );
}
