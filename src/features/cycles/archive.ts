// The archive dialog's wording (pure, so it is unit-tested).
import { formatBytes } from "@/lib/format";

export type ArchiveSummary = {
  photosRemove: number;
  photosRemoveBytes: number;
  photosKeep: number;
  pptxRemove: number;
  pptxRemoveBytes: number;
  pptxKeep: number;
};

const n = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export function archiveSummaryLines(s: ArchiveSummary): { removed: string[]; kept: string[] } {
  const removed: string[] = [];
  if (s.photosRemove) {
    removed.push(
      `${n(s.photosRemove, "photo")} not chosen for any frame (${formatBytes(s.photosRemoveBytes)})`,
    );
  }
  if (s.pptxRemove) {
    removed.push(
      `${n(s.pptxRemove, "PowerPoint file")} of converted newsletters (${formatBytes(s.pptxRemoveBytes)})`,
    );
  }
  const kept = [`${n(s.photosKeep, "chosen photo")}`, "the converted PDFs and JPEGs"];
  if (s.pptxKeep) {
    kept.push(`${n(s.pptxKeep, "PowerPoint file")} of newsletters never converted`);
  }
  kept.push("the units, clients and Excel data");
  return { removed, kept };
}
