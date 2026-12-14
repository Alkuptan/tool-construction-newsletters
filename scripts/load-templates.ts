/**
 * Load the 15 reference templates (Kickoff pack/reference/Templates) as
 * version 1, and link each project to its template as in
 * Kickoff pack/reference/config/projects.json.
 *   pnpm load-templates          → LOCAL database (.env.local)
 *   pnpm load-templates:cloud    → CLOUD project (.env.production.local), once at go-live
 *
 * Safe to run again: a template that already has a version is left alone,
 * and a project that already has a template keeps it. Uses the service-role
 * client (scripts/ may), because files cannot be stored from SQL.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { readTemplate } from "../src/lib/merge/template-reader";
import { nameKey } from "../src/lib/merge/text";
import type { Database, Json } from "../src/lib/supabase/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SECRET_KEY.");
  process.exit(1);
}
const db = createClient<Database>(url, secret, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const REF = path.join(process.cwd(), "Kickoff pack", "reference");
type Config = {
  defaultTemplate: string;
  projects: { name: string; template: string }[];
};
const config = JSON.parse(
  readFileSync(path.join(REF, "config", "projects.json"), "utf8"),
) as Config;
const MIME = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

/** "Kamaran template.pptx" → "Kamaran" */
const templateName = (file: string) => file.replace(/\s*template\.pptx$/i, "").trim();

async function ensureTemplate(file: string, isDefault: boolean): Promise<string> {
  const name = templateName(file);
  const { data: all, error } = await db.from("templates").select("id, name, active_version_id");
  if (error) throw error;
  let row = all.find((t) => nameKey(t.name) === nameKey(name));
  if (!row) {
    const { data, error: insError } = await db
      .from("templates")
      .insert({ name, is_default: isDefault })
      .select("id, name, active_version_id")
      .single();
    if (insError) throw insError;
    row = data;
  }
  if (row.active_version_id) {
    console.log(`= ${name}: already has a version`);
    return row.id;
  }
  const bytes = readFileSync(path.join(REF, "Templates", file));
  const report = readTemplate(bytes);
  const storagePath = `${row.id}/${randomUUID()}.pptx`;
  const { error: upError } = await db.storage
    .from("templates")
    .upload(storagePath, bytes, { contentType: MIME, upsert: false });
  if (upError) throw upError;
  const { data: version, error: vError } = await db
    .from("template_versions")
    .insert({
      template_id: row.id,
      version_no: 1,
      storage_path: storagePath,
      file_name: file,
      file_size: bytes.length,
      report: report as unknown as Json,
    })
    .select("id")
    .single();
  if (vError) throw vError;
  const { error: aError } = await db
    .from("templates")
    .update({ active_version_id: version.id })
    .eq("id", row.id);
  if (aError) throw aError;
  console.log(
    `✔ ${name}: version 1 (${report.frames.length} frames, ${report.fields.length} fields, ${report.problems.length} problems)`,
  );
  return row.id;
}

async function main() {
  const ids = new Map<string, string>();
  const files = new Set([
    config.defaultTemplate,
    ...config.projects.map((p) => p.template).filter(Boolean),
  ]);
  for (const file of files)
    ids.set(file, await ensureTemplate(file, file === config.defaultTemplate));

  const { data: projects, error } = await db.from("projects").select("id, name, template_id");
  if (error) throw error;
  for (const p of config.projects) {
    if (!p.template) continue;
    const row = projects.find((r) => nameKey(r.name) === nameKey(p.name));
    if (!row || row.template_id) continue;
    const { error: uError } = await db
      .from("projects")
      .update({ template_id: ids.get(p.template)! })
      .eq("id", row.id);
    if (uError) throw uError;
    console.log(`  ${p.name} → ${templateName(p.template)}`);
  }
  console.log("Templates loaded.");
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
