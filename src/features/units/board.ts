import "server-only";
// The cycle's units with everything worked out: template, photos by slot,
// field values, stage. Used by the Units and Unit screens and, so generating
// uses exactly what the screens show, by the generate actions.
import { createClient } from "@/lib/supabase/server";
import {
  nameKey,
  newsletterFingerprint,
  unitKeyLoose,
  valuesFor,
  type PhotoFrame,
  type TemplateReport,
} from "@/lib/merge";
import { naturalCompare } from "@/lib/merge/zip";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type Stage =
  | "not_this_quarter"
  | "no_template"
  | "waiting"
  | "ready"
  | "generated"
  | "converted"
  | "approved"
  | "draft_made"
  | "sent";

export const STAGE_LABEL: Record<Stage, string> = {
  not_this_quarter: "Not this quarter",
  no_template: "No template",
  waiting: "Waiting for photos",
  ready: "Ready",
  generated: "Generated",
  converted: "Converted",
  approved: "Approved",
  draft_made: "Draft made",
  sent: "Sent",
};

export type BoardClient = { id: string; name: string; email: string; role: "to" | "cc" };

export type BoardPhoto = {
  id: string;
  storagePath: string;
  fileName: string;
  sourcePath: string;
  takenAt: string | null;
  width: number | null;
  height: number | null;
  fileSize: number;
  slot: number | null;
  /** other units this photo also belongs to (shared photos like NB-064A-B) */
  sharedWith: string[];
};

export type BoardUnit = {
  id: string;
  unitCode: string;
  projectId: string | null;
  projectName: string;
  projectOrder: number;
  knownProject: boolean;
  exportThisQuarter: boolean;
  poc: number | null;
  statusText: string;
  description: string;
  deliveryDate: string | null;
  deliveryText: string;
  sourceSheet: string;
  extra: Record<string, unknown>;
  template: {
    templateId: string;
    name: string;
    isDefault: boolean;
    versionId: string;
    versionNo: number;
    storagePath: string;
    frames: PhotoFrame[];
    problems: string[];
  } | null;
  photos: BoardPhoto[];
  /** Image N → photo id */
  slots: Record<number, string>;
  framesFilled: number;
  framesNeeded: number;
  values: Record<string, string>;
  fingerprint: string;
  newsletter: {
    id: string;
    fileName: string;
    storagePath: string;
    templateVersionId: string;
    generatedAt: string;
    emptyFields: string[];
    framesWithoutPhoto: number[];
    outOfDate: boolean;
    stage: "generated" | "converted" | "approved" | "draft_made" | "sent";
    pdfPath: string | null;
    jpgPath: string | null;
    convertedAt: string | null;
    approvedAt: string | null;
    approvedBy: string | null;
    draftAt: string | null;
    sentAt: string | null;
  } | null;
  clients: BoardClient[];
  stage: Stage;
  problems: string[];
};

const PAGE = 1000;

/** PostgREST answers at most 1000 rows; read page by page. */
async function all<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < PAGE) return out;
  }
}

function frameNumbers(frames: PhotoFrame[]): number[] {
  return [...new Set(frames.map((f) => f.n))].sort((a, b) => a - b);
}

/**
 * Load the board for a cycle (or only some of its units). `today` is the
 * day used for {{Newsletter Date}}.
 */
export async function loadBoard(
  supabase: Supabase,
  cycle: { id: string; periodLabel: string },
  opts: { unitIds?: string[]; today?: Date } = {},
): Promise<BoardUnit[]> {
  const today = opts.today ?? new Date();
  const only = opts.unitIds;

  const [units, figures, templates, links, newsletters, clients] = await Promise.all([
    all((from, to) => {
      let q = supabase
        .from("cycle_units")
        .select(
          "id, unit_code, project_id, project_name, poc, status_text, description, delivery_date, delivery_text, source_sheet, export_this_quarter, extra, project:projects(name, sort_order, template_id)",
        )
        .eq("cycle_id", cycle.id)
        .eq("removed", false);
      if (only) q = q.in("id", only);
      return q.order("unit_code").order("id").range(from, to);
    }),
    all((from, to) =>
      supabase
        .from("project_figures")
        .select("project_id, project_name, header, poc, description")
        .eq("cycle_id", cycle.id)
        .eq("removed", false)
        .order("id")
        .range(from, to),
    ),
    supabase
      .from("templates")
      .select(
        "id, name, is_default, active:template_versions!templates_active_version_fkey(id, version_no, storage_path, report)",
      )
      .then(({ data, error }) => {
        if (error) throw error;
        return data;
      }),
    all((from, to) => {
      let q = supabase
        .from("unit_photos")
        .select(
          "cycle_unit_id, slot, photo:photos!inner(id, storage_path, file_name, source_path, taken_at, width, height, file_size)",
        )
        .eq("cycle_id", cycle.id);
      if (only) q = q.in("cycle_unit_id", only);
      return q.order("id").range(from, to);
    }),
    all((from, to) => {
      let q = supabase
        .from("newsletters")
        .select(
          "id, cycle_unit_id, template_version_id, storage_path, file_name, fingerprint, generated_at, empty_fields, frames_without_photo, stage, pdf_path, jpg_path, converted_at, approved_at, draft_at, sent_at, approver:profiles!newsletters_approved_by_fkey(full_name)",
        )
        .eq("cycle_id", cycle.id);
      if (only) q = q.in("cycle_unit_id", only);
      return q.order("id").range(from, to);
    }),
    // clients are kept across cycles, by loose unit code
    all((from, to) =>
      supabase
        .from("clients")
        .select("id, unit_key, name, email, role")
        .order("unit_key")
        .order("created_at")
        .order("id")
        .range(from, to),
    ),
  ]);
  const clientsByKey = new Map<string, BoardClient[]>();
  for (const c of clients) {
    const list = clientsByKey.get(c.unit_key) ?? [];
    list.push({ id: c.id, name: c.name, email: c.email, role: c.role });
    clientsByKey.set(c.unit_key, list);
  }

  // shared photos: which units each photo is linked to (whole cycle, by code)
  const codeOf = new Map(units.map((u) => [u.id, u.unit_code]));
  const photoUnits = new Map<string, string[]>();
  if (links.length) {
    const ids = [...new Set(links.map((l) => l.photo.id))];
    const shared: { photo_id: string; unit: { unit_code: string } | null }[] = [];
    for (let i = 0; i < ids.length; i += 200) {
      const { data, error } = await supabase
        .from("unit_photos")
        .select("photo_id, unit:cycle_units(unit_code)")
        .in("photo_id", ids.slice(i, i + 200));
      if (error) throw error;
      shared.push(...(data as typeof shared));
    }
    for (const s of shared) {
      const list = photoUnits.get(s.photo_id) ?? [];
      if (s.unit) list.push(s.unit.unit_code);
      photoUnits.set(s.photo_id, list);
    }
  }

  type Tpl = NonNullable<BoardUnit["template"]>;
  const tplById = new Map<string, Tpl | null>();
  let defaultTpl: Tpl | null = null;
  for (const t of templates) {
    const v = t.active as unknown as {
      id: string;
      version_no: number;
      storage_path: string;
      report: unknown;
    } | null;
    const report = (v?.report ?? {}) as Partial<TemplateReport>;
    const tpl: Tpl | null = v
      ? {
          templateId: t.id,
          name: t.name,
          isDefault: t.is_default,
          versionId: v.id,
          versionNo: v.version_no,
          storagePath: v.storage_path,
          frames: report.frames ?? [],
          problems: report.problems ?? [],
        }
      : null;
    tplById.set(t.id, tpl);
    if (t.is_default) defaultTpl = tpl;
  }

  const figureByProject = new Map<string, (typeof figures)[number]>();
  const figureByName = new Map<string, (typeof figures)[number]>();
  for (const f of figures) {
    if (f.project_id) figureByProject.set(f.project_id, f);
    figureByName.set(nameKey(f.project_name), f);
  }

  const photosByUnit = new Map<string, BoardPhoto[]>();
  for (const l of links) {
    const p = l.photo;
    const list = photosByUnit.get(l.cycle_unit_id) ?? [];
    list.push({
      id: p.id,
      storagePath: p.storage_path,
      fileName: p.file_name,
      sourcePath: p.source_path,
      takenAt: p.taken_at,
      width: p.width,
      height: p.height,
      fileSize: Number(p.file_size),
      slot: l.slot,
      sharedWith: (photoUnits.get(p.id) ?? []).filter((c) => c !== codeOf.get(l.cycle_unit_id)),
    });
    photosByUnit.set(l.cycle_unit_id, list);
  }
  const nlByUnit = new Map(newsletters.map((n) => [n.cycle_unit_id, n]));

  const board: BoardUnit[] = units.map((u) => {
    const project = u.project as {
      name: string;
      sort_order: number;
      template_id: string | null;
    } | null;
    const template = project?.template_id ? (tplById.get(project.template_id) ?? null) : defaultTpl;
    const photos = (photosByUnit.get(u.id) ?? []).sort(
      (a, b) => (a.slot ?? 99) - (b.slot ?? 99) || naturalCompare(a.sourcePath, b.sourcePath),
    );
    const slots: Record<number, string> = {};
    for (const p of photos) if (p.slot) slots[p.slot] = p.id;
    const needed = template ? frameNumbers(template.frames) : [];
    const filled = needed.filter((n) => slots[n]).length;
    const usedSlots: Record<number, string> = {};
    for (const n of needed) if (slots[n]) usedSlots[n] = slots[n]!;

    const figure =
      (u.project_id ? figureByProject.get(u.project_id) : undefined) ??
      figureByName.get(nameKey(project?.name ?? u.project_name)) ??
      null;
    const image1 = photos.find((p) => p.slot === 1);
    const values = valuesFor({
      period: cycle.periodLabel,
      unit: {
        unit_code: u.unit_code,
        project_name: u.project_name,
        poc: u.poc,
        status_text: u.status_text,
        description: u.description,
        delivery_date: u.delivery_date,
        delivery_text: u.delivery_text,
        extra: (u.extra ?? {}) as Record<string, unknown>,
      },
      projectName: project?.name ?? null,
      figures: figure,
      photoDate: image1?.takenAt ? new Date(image1.takenAt) : null,
      today,
    });
    const fingerprint = template
      ? newsletterFingerprint(values, usedSlots, template.versionId)
      : "";

    const nl = nlByUnit.get(u.id);
    const newsletter = nl
      ? {
          id: nl.id,
          fileName: nl.file_name,
          storagePath: nl.storage_path,
          templateVersionId: nl.template_version_id,
          generatedAt: nl.generated_at,
          emptyFields: nl.empty_fields,
          framesWithoutPhoto: nl.frames_without_photo,
          // a sent newsletter is history: later changes do not undo it
          outOfDate: nl.stage !== "sent" && nl.fingerprint !== fingerprint,
          stage: nl.stage,
          pdfPath: nl.pdf_path,
          jpgPath: nl.jpg_path,
          convertedAt: nl.converted_at,
          approvedAt: nl.approved_at,
          approvedBy: (nl.approver as { full_name: string } | null)?.full_name ?? null,
          draftAt: nl.draft_at,
          sentAt: nl.sent_at,
        }
      : null;

    let stage: Stage;
    if (!u.export_this_quarter) stage = "not_this_quarter";
    else if (newsletter && !newsletter.outOfDate) stage = newsletter.stage;
    else if (!template) stage = "no_template";
    else if (filled < needed.length) stage = "waiting";
    else stage = "ready";

    const problems: string[] = [];
    if (!u.project_id) problems.push(`The project “${u.project_name}” is not known to the tool.`);
    if (!template) problems.push("No template version to use.");
    else if (template.problems.length) problems.push(`The ${template.name} template has problems.`);
    if (newsletter?.outOfDate)
      problems.push("The newsletter is out of date: data, photos or template changed.");
    if (
      u.export_this_quarter &&
      newsletter &&
      ["approved", "draft_made"].includes(newsletter.stage) &&
      !(clientsByKey.get(unitKeyLoose(u.unit_code)) ?? []).some((c) => c.role === "to")
    )
      problems.push("No client email to send to.");
    if (newsletter?.emptyFields.length)
      problems.push(`Fields that came out empty: ${newsletter.emptyFields.join(", ")}.`);

    return {
      id: u.id,
      unitCode: u.unit_code,
      projectId: u.project_id,
      projectName: project?.name ?? (u.project_name || "(no project)"),
      projectOrder: project?.sort_order ?? 1e9,
      knownProject: !!u.project_id,
      exportThisQuarter: u.export_this_quarter,
      poc: u.poc,
      statusText: u.status_text,
      description: u.description,
      deliveryDate: u.delivery_date,
      deliveryText: u.delivery_text,
      sourceSheet: u.source_sheet,
      extra: (u.extra ?? {}) as Record<string, unknown>,
      template,
      photos,
      slots,
      framesFilled: filled,
      framesNeeded: needed.length,
      values,
      fingerprint,
      newsletter,
      clients: clientsByKey.get(unitKeyLoose(u.unit_code)) ?? [],
      stage,
      problems,
    };
  });

  return board.sort(
    (a, b) =>
      a.projectOrder - b.projectOrder ||
      naturalCompare(a.projectName, b.projectName) ||
      naturalCompare(a.unitCode, b.unitCode),
  );
}

/** "GV-63 Newsletter.pptx" — v1.0's name, safe on Windows. */
export function newsletterFileName(unitCode: string): string {
  const safe =
    String(unitCode)
      .replace(/[\\/:*?"<>|]+/g, "-")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/[. ]+$/, "") || "Untitled";
  return `${safe} Newsletter.pptx`;
}
