"use client";

// Batch three in the browser: Outlook drafts (.eml with the JPEG in the body
// and the PDF attached — Extra Works Hub's builder) and converted-file uploads.
import { toast } from "sonner";
import { zipSync, type Zippable } from "fflate";
import { createClient } from "@/lib/supabase/client";
import { pool, resizeForUpload, saveFile } from "@/lib/photos/browser";
import { buildEml, emlFileName } from "@/lib/newsletter/eml";
import { convertedUploaded, markDraftMade, prepareDrafts, recordConverted } from "../actions";

async function fetchBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`download failed (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

/**
 * Make Outlook drafts for these units: one `.eml`, or a ZIP of them. Units
 * not approved or without a client email are skipped and named.
 */
export async function makeDrafts(unitIds: string[], zipName: string): Promise<number> {
  const prepared = await prepareDrafts({ unitIds });
  if (!prepared.ok) throw new Error(prepared.error);
  const { jobs, skipped } = prepared.data;
  for (const s of skipped.slice(0, 5)) toast.warning(`${s.unitCode}: ${s.reason}.`);
  if (!jobs.length) return 0;

  const files: Zippable = {};
  const made: string[] = [];
  await pool(jobs, 3, async (job) => {
    const [pdf, jpg] = await Promise.all([fetchBytes(job.pdfUrl), fetchBytes(job.jpgUrl)]);
    // a picture about as wide as the message, not the converter's full size
    const small = await resizeForUpload(new Blob([jpg as BlobPart], { type: "image/jpeg" }), {
      maxEdge: 1200,
      quality: 0.85,
      keepOriginals: false,
    });
    const eml = buildEml({
      to: job.to,
      cc: job.cc,
      subject: job.subject,
      body: job.body,
      threadTopic: `Construction update ${job.unitCode}`,
      inline: {
        filename: `${job.fileBase}.jpg`,
        mimeType: "image/jpeg",
        base64: toBase64(new Uint8Array(await small.blob.arrayBuffer())),
        contentId: "newsletter",
      },
      attachments: [
        { filename: `${job.fileBase}.pdf`, mimeType: "application/pdf", base64: toBase64(pdf) },
      ],
    });
    files[emlFileName(job.fileBase)] = [new TextEncoder().encode(eml), { level: 6 }];
    made.push(job.unitId);
  });

  const names = Object.keys(files);
  if (names.length === 1) {
    const [bytes] = files[names[0]!] as [Uint8Array, unknown];
    saveFile(new Blob([bytes as BlobPart], { type: "message/rfc822" }), names[0]!);
  } else {
    saveFile(new Blob([zipSync(files) as BlobPart], { type: "application/zip" }), zipName);
  }
  const marked = await markDraftMade({ unitIds: made });
  if (!marked.ok) toast.error(marked.error);
  return made.length;
}

export type ConvertedUpload = { unitId: string; pdf: File | null; jpg: File | null };

/** Upload converted PDF/JPEG pairs, 3 units at a time. */
export async function uploadConverted(
  items: ConvertedUpload[],
  cycleId: string,
  onDone: (unitId: string, error?: string) => void,
): Promise<void> {
  const supabase = createClient();
  await pool(items, 3, async (item) => {
    try {
      const put = async (file: File | null, ext: "pdf" | "jpg", type: string) => {
        if (!file) return undefined;
        const path = `${cycleId}/${item.unitId}/${crypto.randomUUID()}.${ext}`;
        const { error } = await supabase.storage
          .from("newsletters")
          .upload(path, file, { contentType: type, upsert: false });
        if (error) throw new Error("the upload failed");
        return path;
      };
      const [pdfPath, jpgPath] = await Promise.all([
        put(item.pdf, "pdf", "application/pdf"),
        put(item.jpg, "jpg", "image/jpeg"),
      ]);
      const res = await recordConverted({ unitId: item.unitId, pdfPath, jpgPath });
      if (!res.ok) {
        await supabase.storage
          .from("newsletters")
          .remove([pdfPath, jpgPath].filter((p): p is string => !!p));
        throw new Error(res.error);
      }
      onDone(item.unitId);
    } catch (err) {
      onDone(item.unitId, err instanceof Error ? err.message : "failed");
    }
  });
  await convertedUploaded();
}
