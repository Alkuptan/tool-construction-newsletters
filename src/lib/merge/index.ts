// The merge engine (M2) — one pure TypeScript module, no browser or server
// dependencies (DECISIONS 0004). Batch one has the template reader; filling
// a template for a unit (`replaceInParagraph`, `buildPptx`) arrives in batch 2.
export * from "./fields";
export * from "./template-reader";
export * from "./text";
export {
  unzip,
  entryBytes,
  entryText,
  zipText,
  naturalCompare,
  type Zip,
  type ZipEntry,
} from "./zip";
