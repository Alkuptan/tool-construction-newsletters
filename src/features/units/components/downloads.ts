"use client";

import { toast } from "sonner";
import { zipSync, type Zippable } from "fflate";
import { saveFile } from "@/lib/photos/browser";
import { newsletterLinks } from "../actions";

/** Download one newsletter, or several as one ZIP (stored, not compressed: PPTX already is). */
export async function downloadNewsletters(unitIds: string[], zipName: string): Promise<void> {
  const res = await newsletterLinks({ unitIds });
  if (!res.ok) {
    toast.error(res.error);
    return;
  }
  const { links } = res.data;
  if (links.length === 1) {
    const r = await fetch(links[0]!.url);
    if (!r.ok) throw new Error("The download failed.");
    saveFile(await r.blob(), links[0]!.fileName);
    return;
  }
  const files: Zippable = {};
  for (const l of links) {
    const r = await fetch(l.url);
    if (!r.ok) throw new Error(`${l.fileName} did not download.`);
    let name = l.fileName;
    for (let i = 2; name in files; i++) name = l.fileName.replace(/\.pptx$/, ` (${i}).pptx`);
    files[name] = [new Uint8Array(await r.arrayBuffer()), { level: 0 }];
  }
  // the converter travels with the PPTX: unzip, double-click the .bat
  for (const name of ["Convert to PDF and JPEG.bat", "tools/convert.ps1"]) {
    const r = await fetch(`/converter/${encodeURI(name)}`);
    if (r.ok) files[name] = [new Uint8Array(await r.arrayBuffer()), { level: 6 }];
  }
  saveFile(new Blob([zipSync(files) as BlobPart], { type: "application/zip" }), zipName);
}
