// docs/SPEC.md role matrix, enforced by the DATABASE (RLS + storage
// policies), whatever the screens do. Each seeded dev user signs in with the
// publishable key — exactly what a browser could do — and tries things.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/supabase/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const PASSWORD = "devpassword123";
const PPTX = "application/vnd.openxmlformats-officedocument.presentationml.presentation";

type Db = SupabaseClient<Database>;

async function signIn(email: string): Promise<Db> {
  const client = createClient<Database>(url, key, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw new Error(`${email}: ${error.message}`);
  return client;
}

let admin: Db, designer: Db, relations: Db, viewer: Db;
let cycleId: string;
let openedHere = false;
let templateId: string;
let projectId: string;
const stamp = Date.now().toString(36);

beforeAll(async () => {
  [admin, designer, relations, viewer] = await Promise.all([
    signIn("admin@dev.local"),
    signIn("designer@dev.local"),
    signIn("relations@dev.local"),
    signIn("member@dev.local"),
  ]);

  const { data: open } = await admin.from("cycles").select("id").eq("state", "open").maybeSingle();
  if (open) {
    cycleId = open.id;
  } else {
    const { data: me } = await admin.auth.getUser();
    const { data: imp, error } = await admin
      .from("imports")
      .insert({
        period_label: `RLS-${stamp}`,
        file_name: "rls-test.xlsx",
        staged_by: me.user!.id,
        payload: {
          units: [
            {
              unit_code: "RLS-1",
              unit_key: "RLS-1",
              project_name: "Nowhere",
              extra: { Unit: "RLS-1" },
            },
          ],
          figures: [],
        },
      })
      .select("id")
      .single();
    if (error) throw error;
    const { data: id, error: applyError } = await admin.rpc("apply_import", {
      p_import_id: imp.id,
    });
    if (applyError) throw applyError;
    cycleId = id;
    openedHere = true;
  }
  const { data: t } = await admin.from("templates").select("id").limit(1).single();
  templateId = t!.id;
  const { data: p } = await admin.from("projects").select("id").limit(1).single();
  projectId = p!.id;
});

afterAll(async () => {
  if (openedHere) await admin.from("cycles").update({ state: "closed" }).eq("id", cycleId);
});

async function uploadTemplateFile(client: Db) {
  return client.storage
    .from("templates")
    .upload(`${templateId}/${crypto.randomUUID()}.pptx`, new Blob(["x"], { type: PPTX }), {
      contentType: PPTX,
    });
}

describe("designer", () => {
  it("CAN create a template, upload a file and add a version", async () => {
    const { data: me } = await designer.auth.getUser();
    const { data: t, error } = await designer
      .from("templates")
      .insert({ name: `Designer test ${stamp}`, created_by: me.user!.id })
      .select("id")
      .single();
    expect(error).toBeNull();
    const { error: upError } = await uploadTemplateFile(designer);
    expect(upError).toBeNull();
    const { error: vError } = await designer.from("template_versions").insert({
      template_id: t!.id,
      version_no: 1,
      storage_path: `${t!.id}/x.pptx`,
      file_name: "x.pptx",
      file_size: 1,
      uploaded_by: me.user!.id,
    });
    expect(vError).toBeNull();
  });

  it("CANNOT see units, cycles or project figures", async () => {
    expect((await designer.from("cycle_units").select("id")).data).toEqual([]);
    expect((await designer.from("cycles").select("id")).data).toEqual([]);
    expect((await designer.from("project_figures").select("id")).data).toEqual([]);
    expect((await designer.from("imports").select("id")).data).toEqual([]);
  });

  it("CAN read the project list and the Excel column names", async () => {
    expect((await designer.from("projects").select("id")).data!.length).toBeGreaterThan(0);
    expect((await designer.rpc("current_excel_headers")).error).toBeNull();
  });

  it("CANNOT import Excel, edit projects, settings or see storage", async () => {
    const { data: me } = await designer.auth.getUser();
    const imp = await designer
      .from("imports")
      .insert({ period_label: "X", file_name: "x.xlsx", staged_by: me.user!.id, payload: {} });
    expect(imp.error?.code).toBe("42501");
    const upd = await designer
      .from("projects")
      .update({ name: "Hacked" })
      .eq("id", projectId)
      .select("id");
    expect(upd.data).toEqual([]);
    expect((await designer.from("app_settings").select("id")).data).toEqual([]);
    expect((await designer.rpc("storage_usage")).error?.code).toBe("42501");
  });

  it("CANNOT change an uploaded version's file", async () => {
    const { data: v } = await admin
      .from("template_versions")
      .select("id, file_name")
      .limit(1)
      .single();
    const upd = await designer
      .from("template_versions")
      .update({ file_name: "changed.pptx" })
      .eq("id", v!.id)
      .select("id");
    expect(upd.data).toEqual([]);
  });
});

describe("client relations", () => {
  it("CAN see the cycle and its units", async () => {
    expect((await relations.from("cycles").select("id").eq("id", cycleId)).data).toHaveLength(1);
    expect(
      (await relations.from("cycle_units").select("id").eq("cycle_id", cycleId)).data!.length,
    ).toBeGreaterThan(0);
  });

  it("CANNOT upload templates", async () => {
    const { data: me } = await relations.auth.getUser();
    const ins = await relations
      .from("templates")
      .insert({ name: `CR ${stamp}`, created_by: me.user!.id });
    expect(ins.error?.code).toBe("42501");
    const { error } = await uploadTemplateFile(relations);
    expect(error).not.toBeNull();
    const act = await relations
      .from("templates")
      .update({ name: "x" })
      .eq("id", templateId)
      .select("id");
    expect(act.data).toEqual([]);
  });

  it("CANNOT import or apply, or change units", async () => {
    const { data: me } = await relations.auth.getUser();
    const imp = await relations
      .from("imports")
      .insert({ period_label: "X", file_name: "x.xlsx", staged_by: me.user!.id, payload: {} });
    expect(imp.error?.code).toBe("42501");
    const upd = await relations
      .from("cycle_units")
      .update({ status_text: "x" })
      .eq("cycle_id", cycleId)
      .select("id");
    expect(upd.data).toEqual([]);
    const close = await relations
      .from("cycles")
      .update({ state: "closed" })
      .eq("id", cycleId)
      .select("id");
    expect(close.data).toEqual([]);
  });
});

describe("viewer", () => {
  it("CAN see units and templates", async () => {
    expect(
      (await viewer.from("cycle_units").select("id").eq("cycle_id", cycleId)).data!.length,
    ).toBeGreaterThan(0);
    expect((await viewer.from("templates").select("id")).data!.length).toBeGreaterThan(0);
  });

  it("CANNOT write anything", async () => {
    const { data: me } = await viewer.auth.getUser();
    expect(
      (await viewer.from("templates").insert({ name: `V ${stamp}`, created_by: me.user!.id })).error
        ?.code,
    ).toBe("42501");
    expect((await uploadTemplateFile(viewer)).error).not.toBeNull();
    expect(
      (await viewer.from("projects").update({ name: "x" }).eq("id", projectId).select("id")).data,
    ).toEqual([]);
    expect(
      (await viewer.from("project_aliases").insert({ project_id: projectId, alias: "x" })).error
        ?.code,
    ).toBe("42501");
    expect((await viewer.from("cycles").insert({ period_label: `V-${stamp}` })).error?.code).toBe(
      "42501",
    );
    expect(
      (
        await viewer
          .from("cycle_units")
          .update({ status_text: "x" })
          .eq("cycle_id", cycleId)
          .select("id")
      ).data,
    ).toEqual([]);
    expect(
      (
        await viewer
          .from("app_settings")
          .update({ cc_emails: ["x@y.z"] })
          .eq("id", true)
          .select("id")
      ).data,
    ).toEqual([]);
  });

  it("CANNOT make itself an admin", async () => {
    const { data: me } = await viewer.auth.getUser();
    const { error } = await viewer.from("profiles").update({ role: "admin" }).eq("id", me.user!.id);
    expect(error?.code).toBe("42501");
  });
});

describe("admin", () => {
  it("CAN edit projects, settings and see storage", async () => {
    const { data: p } = await admin
      .from("projects")
      .select("id, name")
      .eq("id", projectId)
      .single();
    const upd = await admin
      .from("projects")
      .update({ name: p!.name })
      .eq("id", projectId)
      .select("id");
    expect(upd.data).toHaveLength(1);
    expect((await admin.from("app_settings").select("id")).data).toHaveLength(1);
    expect((await admin.rpc("storage_usage")).error).toBeNull();
  });

  it("only the admin can see what archiving a cycle would remove", async () => {
    const { data: c } = await admin.from("cycles").select("id").limit(1).single();
    const args = { p_cycle_id: c!.id };
    expect((await admin.rpc("cycle_archive_summary", args)).error).toBeNull();
    expect((await admin.rpc("cycle_archive_batch", { ...args, p_limit: 5 })).error).toBeNull();
    for (const other of [relations, designer, viewer]) {
      expect((await other.rpc("cycle_archive_summary", args)).error?.code).toBe("42501");
      expect((await other.rpc("cycle_archive_batch", { ...args, p_limit: 5 })).error?.code).toBe(
        "42501",
      );
    }
  });

  it("only one cycle can be open at a time", async () => {
    const { error } = await admin.from("cycles").insert({ period_label: `SECOND-${stamp}` });
    expect(error?.code).toBe("23505");
  });
});

describe("photos, slots and newsletters (batch two)", () => {
  const JPEG = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xd9])], { type: "image/jpeg" });
  let unitId: string;
  let photoId: string;

  beforeAll(async () => {
    const { data: u } = await admin
      .from("cycle_units")
      .select("id")
      .eq("cycle_id", cycleId)
      .limit(1)
      .single();
    unitId = u!.id;
  });

  async function addPhoto(client: Db) {
    const { data: me } = await client.auth.getUser();
    const path = `${cycleId}/${crypto.randomUUID()}.jpg`;
    const up = await client.storage
      .from("photos")
      .upload(path, JPEG, { contentType: "image/jpeg" });
    const row = await client
      .from("photos")
      .insert({
        cycle_id: cycleId,
        storage_path: path,
        source_path: `RLS/${path}`,
        source_key: `${path}|1|1`,
        file_name: "x.jpg",
        file_size: 4,
        uploaded_by: me.user!.id,
      })
      .select("id")
      .single();
    return { up, row };
  }

  it("client relations CAN upload a photo, link it to a unit and set its slot", async () => {
    const { up, row } = await addPhoto(relations);
    expect(up.error).toBeNull();
    expect(row.error).toBeNull();
    photoId = row.data!.id;
    const link = await relations
      .from("unit_photos")
      .insert({ cycle_id: cycleId, photo_id: photoId, cycle_unit_id: unitId })
      .select("id")
      .single();
    expect(link.error).toBeNull();
    const slot = await relations
      .from("unit_photos")
      .update({ slot: 20 })
      .eq("id", link.data!.id)
      .select("id");
    expect(slot.data).toHaveLength(1);
    expect((await relations.rpc("photo_upload_settings")).error).toBeNull();
  });

  it("a photo cannot be linked to a unit of another cycle", async () => {
    const other = await admin.from("cycles").select("id").neq("id", cycleId).limit(1).maybeSingle();
    if (!other.data) return; // only one cycle locally: nothing to cross
    const { data: u } = await admin
      .from("cycle_units")
      .select("id")
      .eq("cycle_id", other.data.id)
      .limit(1)
      .maybeSingle();
    if (!u) return;
    const link = await relations
      .from("unit_photos")
      .insert({ cycle_id: cycleId, photo_id: photoId, cycle_unit_id: u.id });
    expect(link.error).not.toBeNull();
  });

  it("viewer CAN see photos but CANNOT upload, set slots or record newsletters", async () => {
    expect((await viewer.from("photos").select("id").eq("id", photoId)).data).toHaveLength(1);
    const { up, row } = await addPhoto(viewer);
    expect(up.error).not.toBeNull();
    expect(row.error?.code).toBe("42501");
    const slot = await viewer
      .from("unit_photos")
      .update({ slot: 19 })
      .eq("photo_id", photoId)
      .select("id");
    expect(slot.data).toEqual([]);
    const { data: me } = await viewer.auth.getUser();
    const { data: v } = await admin.from("template_versions").select("id").limit(1).single();
    const nl = await viewer.from("newsletters").insert({
      cycle_id: cycleId,
      cycle_unit_id: unitId,
      template_version_id: v!.id,
      storage_path: "x.pptx",
      file_name: "x.pptx",
      generated_by: me.user!.id,
    });
    expect(nl.error?.code).toBe("42501");
    expect((await viewer.rpc("photo_upload_settings")).error?.code).toBe("42501");
  });

  it("designer CANNOT see photos, links or newsletters", async () => {
    expect((await designer.from("photos").select("id")).data).toEqual([]);
    expect((await designer.from("unit_photos").select("id")).data).toEqual([]);
    expect((await designer.from("newsletters").select("id")).data).toEqual([]);
    const { data: p } = await admin
      .from("photos")
      .select("storage_path")
      .eq("id", photoId)
      .single();
    const dl = await designer.storage.from("photos").download(p!.storage_path);
    expect(dl.error).not.toBeNull();
  });

  it("client relations CAN record a newsletter, only as themselves", async () => {
    const { data: me } = await relations.auth.getUser();
    const { data: adminMe } = await admin.auth.getUser();
    const { data: v } = await admin.from("template_versions").select("id").limit(1).single();
    const row = {
      cycle_id: cycleId,
      cycle_unit_id: unitId,
      template_version_id: v!.id,
      storage_path: `${cycleId}/${unitId}/x.pptx`,
      file_name: "x.pptx",
    };
    const forged = await relations
      .from("newsletters")
      .insert({ ...row, generated_by: adminMe.user!.id });
    expect(forged.error?.code).toBe("42501");
    const ok = await relations
      .from("newsletters")
      .upsert({ ...row, generated_by: me.user!.id }, { onConflict: "cycle_unit_id" });
    expect(ok.error).toBeNull();
  });

  afterAll(async () => {
    if (!photoId) return;
    const { data: p } = await admin
      .from("photos")
      .delete()
      .eq("id", photoId)
      .select("storage_path");
    if (p?.[0]) await admin.storage.from("photos").remove([p[0].storage_path]);
  });
});

describe("clients, approval and re-open (batch three)", () => {
  const code = `RLS-C-${stamp}`;
  let newsletterId: string;

  beforeAll(async () => {
    // the batch-two block recorded a newsletter for this cycle's first unit
    const { data } = await admin
      .from("newsletters")
      .select("id")
      .eq("cycle_id", cycleId)
      .limit(1)
      .single();
    newsletterId = data!.id;
  });

  it("client relations CAN add a client; viewer and designer CANNOT; designer cannot read them", async () => {
    const add = async (client: Db) => {
      const { data: me } = await client.auth.getUser();
      return client.from("clients").insert({
        unit_code: code,
        unit_key: code.replace(/-/g, ""),
        name: "Test Owner",
        email: `owner-${stamp}@example.com`,
        role: "to",
        created_by: me.user!.id,
      });
    };
    expect((await add(relations)).error).toBeNull();
    expect((await add(viewer)).error?.code).toBe("42501");
    expect((await add(designer)).error?.code).toBe("42501");
    expect((await viewer.from("clients").select("id").eq("unit_code", code)).data).toHaveLength(1);
    expect((await designer.from("clients").select("id")).data).toEqual([]);
    expect((await designer.rpc("email_settings")).error?.code).toBe("42501");
    expect((await viewer.rpc("email_settings")).error?.code).toBe("42501");
    expect((await relations.rpc("email_settings")).error).toBeNull();
  });

  it("nobody can record a step as someone else", async () => {
    const { data: adminMe } = await admin.auth.getUser();
    const { data: me } = await relations.auth.getUser();
    const upd = await relations
      .from("newsletters")
      .update({
        stage: "approved",
        approved_at: new Date().toISOString(),
        approved_by: adminMe.user!.id,
      })
      .eq("id", newsletterId)
      .select("approved_by")
      .single();
    expect(upd.error).toBeNull();
    expect(upd.data!.approved_by).toBe(me.user!.id);
  });

  it("viewer CANNOT approve", async () => {
    const upd = await viewer
      .from("newsletters")
      .update({ stage: "draft_made" })
      .eq("id", newsletterId)
      .select("id");
    expect(upd.data).toEqual([]);
  });

  it("only an admin can re-open a sent newsletter", async () => {
    const sent = await relations
      .from("newsletters")
      .update({ stage: "sent", sent_at: new Date().toISOString() })
      .eq("id", newsletterId)
      .select("id");
    expect(sent.data).toHaveLength(1);
    const back = await relations
      .from("newsletters")
      .update({ stage: "approved", sent_at: null })
      .eq("id", newsletterId);
    expect(back.error?.code).toBe("42501");
    const reopen = await admin
      .from("newsletters")
      .update({ stage: "approved", sent_at: null })
      .eq("id", newsletterId)
      .select("stage")
      .single();
    expect(reopen.data!.stage).toBe("approved");
  });

  afterAll(async () => {
    await relations.from("clients").delete().eq("unit_code", code);
  });
});
